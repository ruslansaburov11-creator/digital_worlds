// In-memory stand-in for the Electron preload API.
// Only used when the UI runs in a plain browser (QA harness / `vite` preview). NEVER used inside Electron.
import type { StudioApi } from '../shared/api'
import type { MediaAsset, MediaKind, Project } from '../shared/types'
import { newProject, uid } from '../shared/model'

export function installDevStub() {
  const projects = new Map<string, Project>()
  const blobs = new Map<string, string>() // `${pid}/${file}` -> blob url
  const summaries = () =>
    [...projects.values()].map((p) => ({ id: p.id, name: p.name, videoType: p.videoType, format: p.format, sceneCount: p.scenes.length, createdAt: p.createdAt, updatedAt: p.updatedAt }))
  const listeners = new Set<(p: any) => void>()

  async function probeFile(f: File, kind: MediaKind) {
    const url = URL.createObjectURL(f)
    if (kind === 'image') {
      const img = new Image(); img.src = url; await img.decode().catch(() => {})
      return { url, duration: 0, width: img.naturalWidth, height: img.naturalHeight }
    }
    const el = document.createElement(kind === 'video' ? 'video' : 'audio')
    el.src = url
    await new Promise((r) => { el.onloadedmetadata = r; el.onerror = r })
    return { url, duration: el.duration || 0, width: (el as HTMLVideoElement).videoWidth, height: (el as HTMLVideoElement).videoHeight }
  }
  const kindOf = (f: File): MediaKind | null => f.type.startsWith('image') ? 'image' : f.type.startsWith('video') ? 'video' : f.type.startsWith('audio') ? 'audio' : null

  async function ingest(pid: string, files: File[], expect?: MediaKind) {
    const assets: MediaAsset[] = []; const errors: string[] = []
    for (const f of files) {
      const kind = kindOf(f)
      if (!kind || (expect && kind !== expect)) { errors.push(`Неподдерживаемый файл: ${f.name}`); continue }
      const info = await probeFile(f, kind)
      const id = uid(); const file = `assets/${id}-${f.name}`
      blobs.set(`${pid}/${file}`, info.url)
      assets.push({ id, kind, name: f.name, file, duration: info.duration, width: info.width, height: info.height })
    }
    return { assets, errors }
  }

  const api: StudioApi = {
    platform: 'browser',
    projects: {
      list: async () => summaries(),
      create: async (n, t, f) => { const p = newProject(n, t, f); projects.set(p.id, structuredClone(p)); return p },
      open: async (id) => structuredClone(projects.get(id) ?? null),
      save: async (p) => { projects.set(p.id, structuredClone(p)) },
      remove: async (id) => { projects.delete(id); return true },
      reveal: async () => {}
    },
    media: {
      pick: (pid, kind, multiple) => new Promise((resolve) => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.multiple = multiple; inp.hidden = true
        inp.accept = kind + '/*'; document.body.appendChild(inp)
        inp.onchange = async () => { const r = await ingest(pid, [...(inp.files ?? [])], kind); inp.remove(); resolve(r) }
        inp.addEventListener('cancel', () => { inp.remove(); resolve({ assets: [], errors: [] }) })
        inp.click()
      }),
      importPaths: async () => ({ assets: [], errors: [] }),
      pathFor: () => '',
      waveform: async () => Array.from({ length: 200 }, (_, i) => Math.abs(Math.sin(i / 7)) * 0.8),
      url: (pid, rel) => blobs.get(`${pid}/${rel}`) ?? ''
    },
    script: {
      pickFile: () => new Promise((resolve) => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.txt,.md'; inp.hidden = true; document.body.appendChild(inp)
        inp.onchange = async () => { const f = inp.files?.[0]; inp.remove(); resolve(f ? { name: f.name, text: await f.text() } : null) }
        inp.addEventListener('cancel', () => { inp.remove(); resolve(null) })
        inp.click()
      })
    },
    autobuild: {
      pickFolder: async () => { throw new Error('Сборка из папки доступна только в приложении (браузерная заглушка).') },
      rescan: async () => null,
      build: async () => { throw new Error('Сборка из папки доступна только в приложении.') }
    },
    exporter: {
      start: async () => ({ phase: 'error', percent: 0, message: 'Экспорт доступен только в приложении Electron (браузерная заглушка).' }),
      cancel: async () => {}, reveal: async () => {},
      onProgress: (cb) => { listeners.add(cb); return () => listeners.delete(cb) }
    },
    secrets: { status: async () => ({}), set: async () => ({ ok: false, error: 'Заглушка браузера' }), remove: async () => {} },
    providers: { list: async () => [
      { id: 'anthropic', name: 'Anthropic Claude', kind: ['llm'], status: 'planned', keyLabel: 'API key', docsUrl: '', description: 'Разбивка сценария на сцены.' },
      { id: 'elevenlabs', name: 'ElevenLabs', kind: ['voice'], status: 'planned', keyLabel: 'xi-api-key', docsUrl: '', description: 'Синтез озвучки.' }
    ] },
    app: { onBeforeClose: () => () => {}, closeReady: async () => {} },
    system: { info: async () => ({ version: 'dev', ffmpeg: 'browser stub', platform: 'browser', dataDir: '(memory)', encryptionAvailable: false }) }
  }
  window.studio = api
}
