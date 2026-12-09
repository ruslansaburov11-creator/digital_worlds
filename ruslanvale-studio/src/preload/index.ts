import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { StudioApi } from '../shared/api'

const inv = (ch: string, ...a: unknown[]) => ipcRenderer.invoke(ch, ...a)

const api: StudioApi = {
  platform: process.platform,
  projects: {
    list: () => inv('projects:list'),
    create: (n, t, f) => inv('projects:create', n, t, f),
    open: (id) => inv('projects:open', id),
    save: (p) => inv('projects:save', p),
    remove: (id) => inv('projects:remove', id),
    reveal: (id) => inv('projects:reveal', id)
  },
  media: {
    pick: (pid, kind, multiple) => inv('media:pick', pid, kind, multiple),
    importPaths: (pid, paths, kind) => inv('media:importPaths', pid, paths, kind),
    pathFor: (file) => webUtils.getPathForFile(file),
    waveform: (pid, rel) => inv('media:waveform', pid, rel),
    url: (pid, rel) => `rvmedia://${pid}/${rel.split('/').map(encodeURIComponent).join('/')}`
  },
  script: { pickFile: () => inv('script:pickFile') },
  autobuild: {
    pickFolder: () => inv('autobuild:pick'),
    rescan: () => inv('autobuild:rescan'),
    build: (profileId, name, format) => inv('autobuild:build', profileId, name, format)
  },
  exporter: {
    start: (p) => inv('export:start', p),
    cancel: () => inv('export:cancel'),
    reveal: (f) => inv('export:reveal', f),
    onProgress: (cb) => {
      const h = (_: unknown, p: any) => cb(p)
      ipcRenderer.on('export:progress', h)
      return () => ipcRenderer.removeListener('export:progress', h)
    }
  },
  secrets: {
    status: () => inv('secrets:status'),
    set: (p, k) => inv('secrets:set', p, k),
    remove: (p) => inv('secrets:remove', p)
  },
  providers: { list: () => inv('providers:list') },
  system: { info: () => inv('system:info') },
  app: {
    onBeforeClose: (cb) => {
      const h = () => cb()
      ipcRenderer.on('app:before-close', h)
      return () => ipcRenderer.removeListener('app:before-close', h)
    },
    closeReady: (saved) => inv('app:close-ready', saved)
  }
}

contextBridge.exposeInMainWorld('studio', api)
