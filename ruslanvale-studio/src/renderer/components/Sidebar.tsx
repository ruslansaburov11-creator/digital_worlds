import React from 'react'
import { useStore, type ModuleId } from '../store'

const MODULES: { id: ModuleId; label: string; icon: string; needsProject: boolean }[] = [
  { id: 'dashboard', label: 'Проекты', icon: '▦', needsProject: false },
  { id: 'script', label: 'Script Studio', icon: '✎', needsProject: true },
  { id: 'scenes', label: 'Scene Studio', icon: '☰', needsProject: true },
  { id: 'visual', label: 'Visual Studio', icon: '🖼', needsProject: true },
  { id: 'voice', label: 'Voice Studio', icon: '🎙', needsProject: true },
  { id: 'sound', label: 'Sound Studio', icon: '♫', needsProject: true },
  { id: 'export', label: 'Export Studio', icon: '⬇', needsProject: true },
  { id: 'settings', label: 'Настройки', icon: '⚙', needsProject: false }
]

export function Sidebar() {
  const { module, setModule, project, summaries, openProject } = useStore()
  return (
    <nav className="bg-bg-1 border-r border-line flex flex-col h-full overflow-hidden" data-testid="sidebar">
      <div className="panel-title">Модули</div>
      <div className="px-2 space-y-0.5">
        {MODULES.map((m) => {
          const disabled = m.needsProject && !project
          return (
            <button key={m.id} data-testid={`nav-${m.id}`} disabled={disabled} onClick={() => setModule(m.id)}
              className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-left transition disabled:opacity-30 ${module === m.id ? 'bg-accent/20 text-white' : 'hover:bg-bg-3 text-zinc-300'}`}>
              <span className="w-5 text-center">{m.icon}</span>{m.label}
            </button>
          )
        })}
      </div>
      <div className="panel-title mt-3">Недавние проекты</div>
      <div className="px-2 overflow-auto flex-1 space-y-0.5 pb-2">
        {summaries.slice(0, 12).map((s) => (
          <button key={s.id} onClick={() => openProject(s.id)} title={s.name}
            className={`w-full text-left px-2.5 py-1 rounded-md truncate hover:bg-bg-3 ${project?.id === s.id ? 'text-white bg-bg-3' : 'text-zinc-400'}`}>{s.name}</button>
        ))}
      </div>
    </nav>
  )
}
