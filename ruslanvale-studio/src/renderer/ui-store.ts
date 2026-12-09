import { create } from 'zustand'

// ---- persisted workspace layout (per-viewer convenience; safe if storage is unavailable) ----
export interface Layout { sidebarCollapsed: boolean; rightWidth: number; timelineHeight: number; previewHeight: number }
const DEFAULT_LAYOUT: Layout = { sidebarCollapsed: false, rightWidth: 460, timelineHeight: 260, previewHeight: 330 }
function loadLayout(): Layout {
  try { return { ...DEFAULT_LAYOUT, ...JSON.parse(localStorage.getItem('rv.layout') ?? '{}') } } catch { return DEFAULT_LAYOUT }
}
export const useLayout = create<Layout & { set(p: Partial<Layout>): void }>((set, get) => ({
  ...loadLayout(),
  set: (p) => {
    set(p)
    try {
      const { sidebarCollapsed, rightWidth, timelineHeight, previewHeight } = get()
      localStorage.setItem('rv.layout', JSON.stringify({ sidebarCollapsed, rightWidth, timelineHeight, previewHeight }))
    } catch { /* storage unavailable */ }
  }
}))

// ---- transient UI: dialogs, menus ----
export interface ConfirmReq { title: string; message?: string; confirmLabel?: string; danger?: boolean; resolve(v: boolean): void }
export interface MenuItem { label: string; icon?: React.ReactNode; danger?: boolean; disabled?: boolean; shortcut?: string; onClick(): void }
interface UiState {
  confirm: ConfirmReq | null
  menu: { x: number; y: number; items: MenuItem[] } | null
  newProject: { templateId?: string } | null
  shortcuts: boolean
  autobuild: boolean
}
export const useUi = create<UiState>(() => ({ confirm: null, menu: null, newProject: null, shortcuts: false, autobuild: false }))

export function confirmDialog(o: Omit<ConfirmReq, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => useUi.setState({ confirm: { ...o, resolve } }))
}
export function openMenu(e: { clientX: number; clientY: number; preventDefault(): void }, items: MenuItem[]) {
  e.preventDefault()
  useUi.setState({ menu: { x: e.clientX, y: e.clientY, items } })
}

import { useEffect, useLayoutEffect, useState, type RefObject } from 'react'

export function useWindowWidth(): number {
  const [w, setW] = useState(window.innerWidth)
  useEffect(() => {
    const on = () => setW(window.innerWidth)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return w
}

export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [ref])
  return w
}

/** Effective layout after adapting to the window size (stored values are user preferences). */
export function useEffectiveLayout() {
  const l = useLayout()
  const ww = useWindowWidth()
  const autoCollapsed = ww < 1240
  return {
    sidebarCollapsed: l.sidebarCollapsed || autoCollapsed,
    autoCollapsed,
    rightWidth: Math.round(Math.min(l.rightWidth, Math.max(320, ww * 0.34))),
    timelineHeight: l.timelineHeight,
    previewHeight: l.previewHeight
  }
}
