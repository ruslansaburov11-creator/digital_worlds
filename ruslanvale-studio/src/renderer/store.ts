import { create } from 'zustand'
import { produce } from 'immer'
import type { AudioClip, ExportProgress, MediaAsset, Project, ProjectSummary, Scene } from '../shared/types'
import { newScene, uid } from '../shared/model'

export type ModuleId = 'dashboard' | 'script' | 'scenes' | 'visual' | 'voice' | 'sound' | 'export' | 'settings'
export type SaveState = 'saved' | 'dirty' | 'saving' | 'error'

interface State {
  summaries: ProjectSummary[]
  project: Project | null
  module: ModuleId
  sceneId: string | null
  clipId: string | null
  saveState: SaveState
  toast: { kind: 'info' | 'error'; text: string } | null
  exportProgress: ExportProgress | null

  setModule(m: ModuleId): void
  selectScene(id: string | null): void
  selectClip(id: string | null): void
  say(text: string, kind?: 'info' | 'error'): void
  refreshList(): Promise<void>
  createProject(name: string, type: Project['videoType'], format?: Project['format']): Promise<void>
  openProject(id: string): Promise<void>
  closeProject(): Promise<void>
  removeProject(id: string): Promise<void>
  edit(fn: (p: Project) => void): void
  addScene(partial?: Partial<Scene>, at?: number): string
  removeScene(id: string): void
  duplicateScene(id: string): void
  moveScene(from: number, to: number): void
  updateScene(id: string, patch: Partial<Scene>): void
  addAssets(a: MediaAsset[]): void
  addClip(c: Omit<AudioClip, 'id'>): string
  updateClip(id: string, patch: Partial<AudioClip>): void
  removeClip(id: string): void
  flush(): Promise<void>
}

let saveTimer: ReturnType<typeof setTimeout> | undefined

export const useStore = create<State>((set, get) => ({
  summaries: [], project: null, module: 'dashboard', sceneId: null, clipId: null,
  saveState: 'saved', toast: null, exportProgress: null,

  setModule: (module) => set({ module }),
  selectScene: (sceneId) => set({ sceneId, clipId: null }),
  selectClip: (clipId) => set({ clipId }),
  say: (text, kind = 'info') => {
    set({ toast: { kind, text } })
    setTimeout(() => get().toast?.text === text && set({ toast: null }), kind === 'error' ? 8000 : 3500)
  },

  refreshList: async () => set({ summaries: await window.studio.projects.list() }),
  createProject: async (name, type, format) => {
    const p = await window.studio.projects.create(name, type, format)
    await get().refreshList()
    set({ project: p, module: 'script', sceneId: null, clipId: null, saveState: 'saved' })
  },
  openProject: async (id) => {
    await get().flush()
    const p = await window.studio.projects.open(id)
    if (!p) return get().say('Проект не найден', 'error')
    set({ project: p, module: 'scenes', sceneId: p.scenes[0]?.id ?? null, clipId: null, saveState: 'saved' })
  },
  closeProject: async () => {
    await get().flush()
    set({ project: null, module: 'dashboard', sceneId: null, clipId: null })
    await get().refreshList()
  },
  removeProject: async (id) => {
    const ok = await window.studio.projects.remove(id)
    if (ok) {
      if (get().project?.id === id) set({ project: null, module: 'dashboard' })
      await get().refreshList()
    }
  },

  edit: (fn) => {
    const cur = get().project
    if (!cur) return
    const next = produce(cur, fn)
    set({ project: next, saveState: 'dirty' })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void get().flush(), 500)
  },
  flush: async () => {
    clearTimeout(saveTimer)
    const p = get().project
    if (!p || get().saveState === 'saved') return
    set({ saveState: 'saving' })
    try {
      await window.studio.projects.save(p)
      // new edits may have arrived while saving
      set((s) => ({ saveState: s.project === p ? 'saved' : 'dirty' }))
    } catch (e) {
      set({ saveState: 'error' })
      get().say('Не удалось сохранить проект: ' + String(e), 'error')
    }
  },

  addScene: (partial, at) => {
    const s = newScene(partial)
    get().edit((p) => {
      s.title = s.title || `Сцена ${p.scenes.length + 1}`
      p.scenes.splice(at ?? p.scenes.length, 0, s)
    })
    set({ sceneId: s.id, clipId: null })
    return s.id
  },
  removeScene: (id) => {
    const p = get().project!
    const i = p.scenes.findIndex((s) => s.id === id)
    get().edit((d) => {
      d.scenes.splice(i, 1)
      d.audioClips = d.audioClips.filter((c) => c.anchorSceneId !== id)
    })
    const after = get().project!.scenes
    set({ sceneId: after[Math.min(i, after.length - 1)]?.id ?? null })
  },
  duplicateScene: (id) => {
    const p = get().project!
    const i = p.scenes.findIndex((s) => s.id === id)
    const copy = { ...structuredClone(p.scenes[i]), id: uid() }
    copy.title += ' (копия)'
    get().edit((d) => void d.scenes.splice(i + 1, 0, copy))
    set({ sceneId: copy.id })
  },
  moveScene: (from, to) =>
    get().edit((d) => {
      if (from === to || to < 0 || to >= d.scenes.length) return
      const [s] = d.scenes.splice(from, 1)
      d.scenes.splice(to, 0, s)
    }),
  updateScene: (id, patch) =>
    get().edit((d) => {
      const s = d.scenes.find((x) => x.id === id)
      if (s) Object.assign(s, patch)
    }),
  addAssets: (a) => get().edit((d) => void d.assets.push(...a)),
  addClip: (c) => {
    const id = uid()
    get().edit((d) => void d.audioClips.push({ ...c, id }))
    set({ clipId: id })
    return id
  },
  updateClip: (id, patch) =>
    get().edit((d) => {
      const c = d.audioClips.find((x) => x.id === id)
      if (c) Object.assign(c, patch)
    }),
  removeClip: (id) => {
    get().edit((d) => { d.audioClips = d.audioClips.filter((c) => c.id !== id) })
    if (get().clipId === id) set({ clipId: null })
  }
}))
