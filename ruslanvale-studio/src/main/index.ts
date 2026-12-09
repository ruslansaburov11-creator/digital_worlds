import { app, BrowserWindow, dialog, ipcMain, net, protocol, safeStorage, shell } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Database } from '../core/db'
import { FILTERS, importMedia, kindOf, resolveAsset } from '../core/media'
import { ffmpegVersion, waveform } from '../core/ffmpeg'
import { runExport, type ExportHandle } from '../core/export'
import { PROVIDERS } from '../core/providers/registry'
import { assembleProject, scanFolder, type FolderScan } from '../core/autobuild'
import { getProfile } from '../shared/profiles'
import type { FolderSummary } from '../shared/api'
import { newProject } from '../shared/model'
import type { MediaAsset, MediaKind, Project } from '../shared/types'

let db: Database
let win: BrowserWindow | null = null
let currentExport: ExportHandle | null = null
let allowClose = false
let closeTimer: ReturnType<typeof setTimeout> | undefined
/** Folder chosen by the user in the auto-assembly dialog (only this folder can be read). */
let buildDir: string | null = null

/** Caption fonts ship as extraResources in the packaged app. */
function fontsDir(): string {
  return app.isPackaged ? path.join(process.resourcesPath, 'fonts') : path.join(app.getAppPath(), 'resources', 'fonts')
}

function summarize(s: FolderScan): FolderSummary {
  const base = (f?: string) => (f ? path.basename(f) : undefined)
  return {
    folder: s.dir, name: s.name, manifest: s.manifest, music: base(s.music), warnings: s.warnings, ignored: s.ignored,
    scenes: s.scenes.map((x) => ({
      key: x.key, visual: base(x.visual), voice: base(x.voice), text: x.text?.slice(0, 160),
      visualKind: x.visual ? (kindOf(x.visual) === 'video' ? 'video' : 'image') : undefined
    }))
  }
}

// Privacy: no background network traffic from Chromium (component updater, field trials, etc.)
app.commandLine.appendSwitch('disable-background-networking')
app.commandLine.appendSwitch('disable-component-update')

protocol.registerSchemesAsPrivileged([
  { scheme: 'rvmedia', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true, bypassCSP: false } }
])

// ---- security: only allow known provider ids to hold keys ----
const providerIds = new Set(PROVIDERS.map((p) => p.id))

function createWindow() {
  win = new BrowserWindow({
    width: 1500, height: 920, minWidth: 1100, minHeight: 700,
    backgroundColor: '#090710',
    title: 'RuslanVale AI Studio',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 18, y: 17 },
    webPreferences: {
      preload: path.join(import.meta.dirname, '../preload/index.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true
    }
  })
  // Never lose work: before the window closes, the renderer flushes its pending save and reports back.
  win.on('close', async (e) => {
    if (allowClose) return
    e.preventDefault()
    if (currentExport) {
      const r = await dialog.showMessageBox(win!, {
        type: 'warning', buttons: ['Продолжить экспорт', 'Прервать и закрыть'], defaultId: 0, cancelId: 0,
        message: 'Идёт экспорт видео', detail: 'Если закрыть приложение, экспорт будет прерван.'
      })
      if (r.response !== 1) return
      currentExport.cancel()
    }
    win!.webContents.send('app:before-close')
    clearTimeout(closeTimer)
    // renderer unresponsive → do not trap the user
    closeTimer = setTimeout(() => { allowClose = true; win?.close() }, 5000)
  })
  win.on('closed', () => { win = null; allowClose = false })
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('file://') && !url.startsWith('http://localhost')) e.preventDefault()
  })
  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(path.join(import.meta.dirname, '../renderer/index.html'))
}

function registerMediaProtocol() {
  protocol.handle('rvmedia', async (request) => {
    try {
      const u = new URL(request.url)
      const projectId = u.hostname
      const rel = decodeURIComponent(u.pathname.replace(/^\/+/, ''))
      const abs = resolveAsset(db.projectDir(projectId), rel)
      const r = await net.fetch(pathToFileURL(abs).toString(), { headers: request.headers })
      // CORS header is required so Web Audio (gain > 1, fades) can read media elements
      const h = new Headers(r.headers)
      h.set('Access-Control-Allow-Origin', '*')
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}

async function importFiles(projectId: string, files: string[], kind?: MediaKind) {
  const dir = db.projectDir(projectId)
  const assets: MediaAsset[] = []
  const errors: string[] = []
  for (const f of files) {
    try {
      assets.push(await importMedia(dir, f, kind))
    } catch (e) {
      errors.push(e instanceof Error ? e.message : String(e))
    }
  }
  return { assets, errors }
}

function registerIpc() {
  ipcMain.handle('projects:list', () => db.listProjects())
  ipcMain.handle('projects:create', (_e, name: string, type, format) => {
    const p = newProject(String(name), type, format)
    db.saveProject(p)
    return p
  })
  ipcMain.handle('projects:open', (_e, id: string) => db.getProject(id))
  ipcMain.handle('projects:save', (_e, p: Project) => db.saveProject(p))
  ipcMain.handle('projects:remove', async (_e, id: string) => {
    const p = db.getProject(id)
    if (!p) return false
    const r = await dialog.showMessageBox(win!, {
      type: 'warning', buttons: ['Отмена', 'Удалить навсегда'], defaultId: 0, cancelId: 0,
      message: `Удалить проект «${p.name}»?`,
      detail: 'Будут удалены проект и все скопированные в него медиафайлы. Это действие нельзя отменить.'
    })
    if (r.response !== 1) return false
    db.deleteProject(id)
    return true
  })
  ipcMain.handle('projects:reveal', (_e, id: string) => shell.showItemInFolder(db.projectDir(id)))

  ipcMain.handle('media:pick', async (_e, projectId: string, kind: MediaKind, multiple: boolean) => {
    const label = { image: 'Изображения', video: 'Видео', audio: 'Аудио' }[kind]
    const r = await dialog.showOpenDialog(win!, {
      properties: ['openFile', ...(multiple ? (['multiSelections'] as const) : [])],
      filters: [{ name: label, extensions: FILTERS[kind] }]
    })
    if (r.canceled) return { assets: [], errors: [] }
    return importFiles(projectId, r.filePaths, kind)
  })
  ipcMain.handle('media:importPaths', (_e, projectId: string, paths: string[], kind?: MediaKind) =>
    importFiles(projectId, paths.filter((p) => kindOf(p)), kind))
  ipcMain.handle('media:waveform', (_e, projectId: string, rel: string) =>
    waveform(resolveAsset(db.projectDir(projectId), rel)).catch(() => []))

  ipcMain.handle('script:pickFile', async () => {
    const r = await dialog.showOpenDialog(win!, { properties: ['openFile'], filters: [{ name: 'Текст', extensions: ['txt', 'md', 'text'] }] })
    if (r.canceled || !r.filePaths[0]) return null
    const f = r.filePaths[0]
    if (fs.statSync(f).size > 5 * 1024 * 1024) throw new Error('Файл сценария больше 5 МБ')
    return { name: path.basename(f), text: fs.readFileSync(f, 'utf8') }
  })

  ipcMain.handle('autobuild:pick', async () => {
    const r = await dialog.showOpenDialog(win!, { title: 'Папка с материалами для сборки', properties: ['openDirectory'] })
    if (r.canceled || !r.filePaths[0]) return null
    buildDir = r.filePaths[0]
    return summarize(scanFolder(buildDir))
  })
  ipcMain.handle('autobuild:rescan', () => (buildDir ? summarize(scanFolder(buildDir)) : null))
  ipcMain.handle('autobuild:build', async (_e, profileId: string, name: string, format: '16:9' | '9:16') => {
    if (!buildDir) throw new Error('Сначала выберите папку')
    const scan = scanFolder(buildDir)
    let pid: string | null = null
    try {
      const p = await assembleProject(scan, getProfile(profileId), { name: String(name ?? ''), format: format === '9:16' ? '9:16' : '16:9' },
        (id, abs) => { pid = id; return importMedia(db.projectDir(id), abs) })
      db.saveProject(p)
      return p
    } catch (e) {
      // do not leave half-copied files behind
      if (pid && !db.getProject(pid)) fs.rmSync(db.projectDir(pid), { recursive: true, force: true })
      throw e
    }
  })

  ipcMain.handle('export:start', async (_e, p: Project) => {
    if (currentExport) return { phase: 'error', percent: 0, message: 'Экспорт уже выполняется' }
    const r = await dialog.showSaveDialog(win!, {
      defaultPath: path.join(app.getPath('videos'), `${p.name.replace(/[\\/:*?"<>|]/g, '_')}.mp4`),
      filters: [{ name: 'MP4', extensions: ['mp4'] }]
    })
    if (r.canceled || !r.filePath) return { phase: 'cancelled', percent: 0, message: 'Отменено' }
    db.saveProject(p) // make sure what is exported is what is saved
    currentExport = runExport(p, db.projectDir(p.id), r.filePath, (pr) => win?.webContents.send('export:progress', pr), { fontsDir: fontsDir() })
    try {
      return await currentExport.promise
    } finally {
      currentExport = null
    }
  })
  ipcMain.handle('export:cancel', () => currentExport?.cancel())
  ipcMain.handle('export:reveal', (_e, f: string) => shell.showItemInFolder(f))

  // ---- API keys: encrypted with the OS keychain; never returned to the renderer ----
  ipcMain.handle('secrets:status', () => {
    const have = new Set(db.listSecretProviders())
    return Object.fromEntries(PROVIDERS.map((p) => [p.id, have.has(p.id)]))
  })
  ipcMain.handle('secrets:set', (_e, provider: string, key: string) => {
    if (!providerIds.has(provider)) return { ok: false, error: 'Неизвестный провайдер' }
    if (!safeStorage.isEncryptionAvailable())
      return { ok: false, error: 'Системное хранилище ключей недоступно — ключ не сохранён (открытым текстом мы ключи не храним).' }
    const k = String(key).trim()
    if (k.length < 8) return { ok: false, error: 'Слишком короткий ключ' }
    db.setSecretCiphertext(provider, safeStorage.encryptString(k))
    return { ok: true }
  })
  ipcMain.handle('secrets:remove', (_e, provider: string) => { if (providerIds.has(provider)) db.deleteSecret(provider) })

  ipcMain.handle('app:close-ready', async (_e, saved: boolean) => {
    clearTimeout(closeTimer)
    if (!win) return
    if (!saved) {
      const r = await dialog.showMessageBox(win, {
        type: 'warning', buttons: ['Не закрывать', 'Закрыть без сохранения'], defaultId: 0, cancelId: 0,
        message: 'Не удалось сохранить последние изменения', detail: 'Если закрыть окно сейчас, последние изменения проекта будут потеряны.'
      })
      if (r.response !== 1) return
    }
    allowClose = true
    win.close()
  })
  ipcMain.handle('providers:list', () => PROVIDERS)
  ipcMain.handle('system:info', () => {
    let ff = 'не найден'
    try { ff = ffmpegVersion() } catch (e) { ff = String(e) }
    return {
      version: app.getVersion(), ffmpeg: ff, platform: `${process.platform}-${process.arch}`,
      dataDir: db.dataDir, encryptionAvailable: safeStorage.isEncryptionAvailable()
    }
  })
}

app.whenReady().then(() => {
  db = new Database(app.getPath('userData'))
  registerMediaProtocol()
  registerIpc()
  createWindow()
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('before-quit', () => currentExport?.cancel())
