import React, { useEffect } from 'react'
import { Check, CircleAlert, Download, Keyboard, Loader2, X } from 'lucide-react'
import { VIDEO_TYPES } from '../shared/types'
import { useStore } from './store'
import { usePlay, engine } from './playback'
import { useEffectiveLayout, useLayout, useUi } from './ui-store'
import { handleShortcut } from './shortcuts'
import { Sidebar } from './components/Sidebar'
import { Preview } from './components/Preview'
import { Timeline } from './components/Timeline'
import { Properties } from './components/Properties'
import { ConfirmHost, ContextMenuHost, Splitter, Toasts, TooltipLayer } from './components/ui'
import { NewProjectModal, ShortcutsModal } from './components/Dialogs'
import { AutoBuildModal } from './components/AutoBuild'
import { StartScreen } from './modules/StartScreen'
import { ScriptStudio } from './modules/ScriptStudio'
import { SceneStudio } from './modules/SceneStudio'
import { VisualStudio } from './modules/VisualStudio'
import { VoiceStudio } from './modules/VoiceStudio'
import { SoundStudio } from './modules/SoundStudio'
import { ExportStudio } from './modules/ExportStudio'
import { Settings } from './modules/Settings'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

function SaveIndicator() {
  const s = useStore((x) => x.saveState)
  const map = {
    saved: { icon: <Check />, text: 'Сохранено', cls: 'text-fg-subtle' },
    dirty: { icon: <Loader2 className="animate-spin" />, text: 'Изменения…', cls: 'text-fg-muted' },
    saving: { icon: <Loader2 className="animate-spin" />, text: 'Сохранение…', cls: 'text-fg-muted' },
    error: { icon: <CircleAlert />, text: 'Не сохранено', cls: 'text-danger' }
  }[s]
  return <span data-testid="save-state" data-state={s} className={`flex items-center gap-1.5 text-xs [&>svg]:w-3.5 [&>svg]:h-3.5 ${map.cls}`} data-tip="Проект сохраняется автоматически. ⌘S — сохранить сейчас">{map.icon}{map.text}</span>
}

function Header() {
  const { project, edit, closeProject, setModule } = useStore()
  if (!project) return null
  return (
    <header className="h-[var(--header-h)] shrink-0 flex items-center gap-3 px-4 border-b border-border bg-surface/70" style={{ WebkitAppRegion: 'drag' } as any}>
      <div className="flex items-center gap-2 min-w-0" style={{ WebkitAppRegion: 'no-drag' } as any}>
        <input data-testid="project-title" aria-label="Название проекта"
          className="bg-transparent border border-transparent hover:border-border focus:border-primary rounded-md h-8 px-2 -ml-2 outline-none text-md font-semibold min-w-0 w-[min(340px,30vw)] truncate"
          value={project.name} onChange={(e) => edit((p) => { p.name = e.target.value })} />
        <span className="badge badge-neutral shrink-0">{VIDEO_TYPES.find((t) => t.id === project.videoType)?.label}</span>
        <span className="badge badge-primary shrink-0">{project.format}</span>
      </div>
      <div className="ml-auto flex items-center gap-2" style={{ WebkitAppRegion: 'no-drag' } as any}>
        <SaveIndicator />
        <div className="w-px h-5 bg-border mx-1" />
        <button className="btn btn-ghost btn-icon btn-sm" data-tip="Горячие клавиши (?)" aria-label="Горячие клавиши" onClick={() => useUi.setState({ shortcuts: true })}><Keyboard /></button>
        <button className="btn btn-ghost btn-sm" data-tip="Сохранить и вернуться к списку проектов" onClick={() => void closeProject()}><X />Закрыть</button>
        <button className="btn btn-primary btn-sm" onClick={() => setModule('export')}><Download />Экспорт</button>
      </div>
    </header>
  )
}

export function App() {
  const { project, module, flush, refreshList } = useStore()
  const layout = useLayout()
  const eff = useEffectiveLayout()

  useEffect(() => {
    void refreshList()
    const off = window.studio.exporter.onProgress((p) => useStore.setState({ exportProgress: p }))
    const offClose = window.studio.app.onBeforeClose(async () => {
      await useStore.getState().flush()
      const st = useStore.getState()
      await window.studio.app.closeReady(!st.project || st.saveState === 'saved')
    })
    window.addEventListener('keydown', handleShortcut)
    const onUnload = () => void flush()
    window.addEventListener('beforeunload', onUnload)
    return () => { off(); offClose(); window.removeEventListener('keydown', handleShortcut); window.removeEventListener('beforeunload', onUnload) }
  }, [])

  useEffect(() => { usePlay.getState().pause(); usePlay.setState({ time: 0 }); engine.sync(true) }, [project?.id])

  const body = (() => {
    switch (module) {
      case 'script': return <ScriptStudio />
      case 'scenes': return <SceneStudio />
      case 'visual': return <VisualStudio />
      case 'voice': return <VoiceStudio />
      case 'sound': return <SoundStudio />
      case 'export': return <ExportStudio />
      case 'settings': return <Settings />
      default: return null
    }
  })()
  const showStart = !project ? module !== 'settings' : module === 'dashboard'

  return (
    <div className="h-full flex overflow-hidden">
      <div className="shrink-0 transition-[width] duration-200" style={{ width: eff.sidebarCollapsed ? 64 : 232 }}><Sidebar /></div>
      <div className="flex-1 min-w-0 flex flex-col">
        {showStart ? <StartScreen /> : (
          <>
            {window.studio.platform === 'darwin' && !project && <div className="h-9 shrink-0" style={{ WebkitAppRegion: 'drag' } as any} />}
            <Header />
            <div className="flex-1 min-h-0 flex">
              <main className="flex-1 min-w-0 min-h-0 overflow-hidden bg-bg">{body}</main>
              {project && <>
                <Splitter axis="x" onDrag={(d) => layout.set({ rightWidth: clamp(eff.rightWidth - d, 320, Math.min(760, window.innerWidth - 560)) })} onDoubleClick={() => layout.set({ rightWidth: 460 })} />
                <aside className="shrink-0 min-h-0 flex flex-col bg-surface border-l border-border" style={{ width: eff.rightWidth }} aria-label="Предпросмотр и свойства">
                  <div className="shrink-0" style={{ height: layout.previewHeight }}><Preview /></div>
                  <Splitter axis="y" onDrag={(d) => layout.set({ previewHeight: clamp(layout.previewHeight + d, 220, window.innerHeight - 380) })} onDoubleClick={() => layout.set({ previewHeight: 330 })} />
                  <div className="flex-1 min-h-0 border-t border-border"><Properties /></div>
                </aside>
              </>}
            </div>
            {project && <>
              <Splitter axis="y" onDrag={(d) => layout.set({ timelineHeight: clamp(layout.timelineHeight - d, 170, window.innerHeight - 320) })} onDoubleClick={() => layout.set({ timelineHeight: 260 })} />
              <div className="shrink-0 min-w-0" style={{ height: layout.timelineHeight }}><Timeline /></div>
            </>}
          </>
        )}
      </div>
      <NewProjectModal />
      <AutoBuildModal />
      <ShortcutsModal />
      <ConfirmHost />
      <ContextMenuHost />
      <TooltipLayer />
      <Toasts />
    </div>
  )
}
