import React from 'react'
import { Clapperboard, Download, FileText, Image, LayoutGrid, Mic, Music2, PanelLeftClose, PanelLeftOpen, Settings } from 'lucide-react'
import { useStore, type ModuleId } from '../store'
import { useEffectiveLayout, useLayout } from '../ui-store'
import { Logo, LogoMark } from './Logo'

const NAV: { id: ModuleId; label: string; icon: React.ReactNode; key?: string; needsProject: boolean; hint: string }[] = [
  { id: 'dashboard', label: 'Проекты', icon: <LayoutGrid />, needsProject: false, hint: 'Все проекты и шаблоны' },
  { id: 'script', label: 'Script Studio', icon: <FileText />, key: '1', needsProject: true, hint: 'Сценарий и разбивка на сцены' },
  { id: 'scenes', label: 'Scene Studio', icon: <Clapperboard />, key: '2', needsProject: true, hint: 'Список сцен и их содержание' },
  { id: 'visual', label: 'Visual Studio', icon: <Image />, key: '3', needsProject: true, hint: 'Изображения, видео, камера' },
  { id: 'voice', label: 'Voice Studio', icon: <Mic />, key: '4', needsProject: true, hint: 'Озвучка сцен' },
  { id: 'sound', label: 'Sound Studio', icon: <Music2 />, key: '5', needsProject: true, hint: 'Музыка, эффекты, микшер' },
  { id: 'export', label: 'Export Studio', icon: <Download />, key: '6', needsProject: true, hint: 'Экспорт MP4' }
]

export function Sidebar() {
  const { module, setModule, project } = useStore()
  const { sidebarCollapsed: collapsed, autoCollapsed } = useEffectiveLayout()
  const setLayout = useLayout((s) => s.set)
  const item = (m: { id: ModuleId; label: string; icon: React.ReactNode; key?: string; needsProject: boolean; hint: string }) => {
    const disabled = m.needsProject && !project
    const active = module === m.id || (m.id === 'dashboard' && !project && module !== 'settings')
    return (
      <button key={m.id} data-testid={`nav-${m.id}`} disabled={disabled} onClick={() => setModule(m.id)}
        data-tip={collapsed ? m.label : disabled ? 'Сначала откройте проект' : m.hint}
        aria-current={active ? 'page' : undefined}
        className={`group relative w-full flex items-center gap-3 h-9 rounded-md text-left text-base transition-colors disabled:opacity-35 disabled:pointer-events-none
          ${collapsed ? 'justify-center px-0' : 'px-3'}
          ${active ? 'bg-primary/15 text-fg' : 'text-fg-muted hover:text-fg hover:bg-elevated'}`}>
        {active && <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-primary shadow-[0_0_10px_rgb(var(--primary))]" />}
        <span className={`[&>svg]:w-[18px] [&>svg]:h-[18px] ${active ? 'text-primary-soft' : ''}`}>{m.icon}</span>
        {!collapsed && <span className="flex-1 truncate">{m.label}</span>}
        {!collapsed && m.key && project && <span className="text-2xs text-fg-subtle opacity-0 group-hover:opacity-100 transition-opacity">⌘{m.key}</span>}
      </button>
    )
  }
  return (
    <nav className="h-full flex flex-col bg-surface border-r border-border" data-testid="sidebar" aria-label="Модули">
      {window.studio.platform === 'darwin' && <div className="h-9 shrink-0" style={{ WebkitAppRegion: 'drag' } as any} />}
      <div className={`flex items-center h-[var(--header-h)] shrink-0 border-b border-border ${collapsed ? 'justify-center' : 'px-4'}`} style={{ WebkitAppRegion: 'drag' } as any}>
        {collapsed ? <LogoMark size={24} /> : <Logo />}
      </div>
      <div className="px-2 pt-2 space-y-0.5">
        {item(NAV[0])}
        {!collapsed && <div className="section-title px-3 pt-4 pb-1.5">Производство</div>}
        {collapsed && <div className="divider my-2 mx-2" />}
        {NAV.slice(1).map(item)}
      </div>
      <div className="mt-auto px-2 pb-3 space-y-0.5">
        {item({ id: 'settings', label: 'Настройки', icon: <Settings />, key: '7', needsProject: false, hint: 'Провайдеры AI и ключи, система' })}
        {!autoCollapsed && <button className={`w-full flex items-center gap-3 h-9 rounded-md text-fg-subtle hover:text-fg hover:bg-elevated ${collapsed ? 'justify-center' : 'px-3'}`}
          data-tip={collapsed ? 'Развернуть панель' : undefined} onClick={() => setLayout({ sidebarCollapsed: !collapsed })} aria-label={collapsed ? 'Развернуть панель' : 'Свернуть панель'}>
          <span className="[&>svg]:w-[18px] [&>svg]:h-[18px]">{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</span>{!collapsed && <span className="text-sm">Свернуть</span>}
        </button>}
      </div>
    </nav>
  )
}
