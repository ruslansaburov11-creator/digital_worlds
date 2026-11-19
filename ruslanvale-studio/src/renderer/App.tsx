import React, { useEffect } from 'react'
import { useStore } from './store'
import { usePlay, engine } from './playback'
import { Sidebar } from './components/Sidebar'
import { Preview } from './components/Preview'
import { Timeline } from './components/Timeline'
import { Properties } from './components/Properties'
import { Dashboard } from './modules/Dashboard'
import { ScriptStudio } from './modules/ScriptStudio'
import { SceneStudio } from './modules/SceneStudio'
import { VisualStudio } from './modules/VisualStudio'
import { VoiceStudio } from './modules/VoiceStudio'
import { SoundStudio } from './modules/SoundStudio'
import { ExportStudio } from './modules/ExportStudio'
import { Settings } from './modules/Settings'

const SAVE_LABEL = { saved: 'Сохранено', dirty: 'Изменения…', saving: 'Сохранение…', error: 'Ошибка сохранения' } as const

export function App() {
  const { project, module, saveState, toast, edit, closeProject, flush, refreshList } = useStore()

  useEffect(() => {
    void refreshList()
    const off = window.studio.exporter.onProgress((p) => useStore.setState({ exportProgress: p }))
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.matches('input,textarea,select,[contenteditable]') && !(t instanceof HTMLInputElement && t.type === 'range')) return
      if (e.code === 'Space') { e.preventDefault(); usePlay.getState().toggle() }
      if (e.code === 'Delete' || e.code === 'Backspace') {
        const s = useStore.getState()
        if (s.clipId) s.removeClip(s.clipId)
      }
    }
    const onUnload = () => void flush()
    window.addEventListener('keydown', onKey)
    window.addEventListener('beforeunload', onUnload)
    return () => { off(); window.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onUnload) }
  }, [])

  // stop playback when the project changes
  useEffect(() => { usePlay.getState().pause(); usePlay.setState({ time: 0 }); engine.sync(true) }, [project?.id])

  const body = (() => {
    if (!project && module !== 'settings') return <Dashboard />
    switch (module) {
      case 'dashboard': return <Dashboard />
      case 'script': return <ScriptStudio />
      case 'scenes': return <SceneStudio />
      case 'visual': return <VisualStudio />
      case 'voice': return <VoiceStudio />
      case 'sound': return <SoundStudio />
      case 'export': return <ExportStudio />
      case 'settings': return <Settings />
    }
  })()

  return (
    <div className="h-full grid" style={{ gridTemplateColumns: '220px minmax(0,1fr) 380px', gridTemplateRows: '40px minmax(0,1fr) 270px' }}>
      <header className="col-span-3 flex items-center gap-3 bg-bg-1 border-b border-line pr-3 pl-20" style={{ WebkitAppRegion: 'drag' } as any}>
        <span className="font-semibold tracking-tight text-zinc-100">RuslanVale <span className="text-accent-hi">AI Studio</span></span>
        {project && (
          <div className="flex items-center gap-2 ml-4" style={{ WebkitAppRegion: 'no-drag' } as any}>
            <input data-testid="project-title" className="bg-transparent border border-transparent hover:border-line focus:border-accent rounded px-2 py-0.5 outline-none w-64"
              value={project.name} onChange={(e) => edit((p) => { p.name = e.target.value })} />
            <span className="text-[11px] text-zinc-500">{project.format}</span>
          </div>
        )}
        <div className="ml-auto flex items-center gap-3" style={{ WebkitAppRegion: 'no-drag' } as any}>
          {project && <span data-testid="save-state" className={`text-xs ${saveState === 'error' ? 'text-bad' : 'text-zinc-500'}`}>{SAVE_LABEL[saveState]}</span>}
          {project && <button className="btn btn-sm" onClick={() => void closeProject()}>Закрыть проект</button>}
          {project && <button className="btn btn-sm btn-primary" onClick={() => useStore.getState().setModule('export')}>Экспорт</button>}
        </div>
      </header>
      <div className="row-span-2"><Sidebar /></div>
      <main className="min-h-0 min-w-0 overflow-hidden bg-bg-0">{body}</main>
      <aside className="min-h-0 flex flex-col bg-bg-1 border-l border-line">
        {project ? (<><Preview /><div className="flex-1 min-h-0"><Properties /></div></>) : <div className="p-6 text-zinc-500">Откройте или создайте проект.</div>}
      </aside>
      <div className="col-span-2 min-h-0 min-w-0">{project ? <Timeline /> : <div className="h-full border-t border-line bg-bg-1 grid place-items-center text-zinc-600">Монтажная шкала появится после открытия проекта</div>}</div>
      {toast && (
        <div data-testid="toast" className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg shadow-xl border whitespace-pre-wrap max-w-lg ${toast.kind === 'error' ? 'bg-red-950 border-bad text-red-100' : 'bg-bg-3 border-line text-zinc-100'}`}>{toast.text}</div>
      )}
    </div>
  )
}
