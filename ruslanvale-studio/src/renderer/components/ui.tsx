import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle, CheckCircle2, ChevronDown, Info, X, XCircle } from 'lucide-react'
import { useStore } from '../store'
import { useUi } from '../ui-store'

// ------------------------------------------------------------------ inputs
export function NumField({ value, onChange, min, max, step = 0.1, unit, className = '', testId, label }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string; className?: string; testId?: string; label?: string
}) {
  const [text, setText] = useState(String(round(value)))
  useEffect(() => setText(String(round(value))), [value])
  const commit = (t: string) => {
    let v = parseFloat(t.replace(',', '.'))
    if (!isFinite(v)) return setText(String(round(value)))
    if (min !== undefined) v = Math.max(min, v)
    if (max !== undefined) v = Math.min(max, v)
    onChange(round(v))
    setText(String(round(v)))
  }
  const input = (
    <span className={'relative block ' + className}>
      <input data-testid={testId} className="input pr-8 tabular" value={text} inputMode="decimal" aria-label={label}
        onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'ArrowUp') { e.preventDefault(); commit(String(value + step)) }
          if (e.key === 'ArrowDown') { e.preventDefault(); commit(String(value - step)) }
        }} />
      {unit && <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-subtle text-xs pointer-events-none">{unit}</span>}
    </span>
  )
  return label ? <label className="block"><span className="label">{label}</span>{input}</label> : input
}
const round = (n: number) => Math.round(n * 1000) / 1000

export function Slider({ label, value, onChange, min, max, step = 0.01, fmt, testId }: {
  label?: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; fmt?: (v: number) => string; testId?: string
}) {
  const p = ((value - min) / (max - min)) * 100
  return (
    <label className="block">
      {label && <span className="flex justify-between text-xs mb-1"><span className="text-fg-muted font-medium">{label}</span><span className="tabular text-fg">{fmt ? fmt(value) : value.toFixed(2)}</span></span>}
      <input data-testid={testId} type="range" className="range" min={min} max={max} step={step} value={value} style={{ ['--p' as any]: `${p}%` }}
        onChange={(e) => onChange(parseFloat(e.target.value))} onDoubleClick={() => onChange(min <= 1 && max >= 1 && label?.match(/Контраст|Насыщ|Громк/) ? 1 : min <= 0 && max >= 0 ? 0 : value)} />
    </label>
  )
}

export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { id: T; label: string }[] }) {
  return (
    <div className="tabs" role="tablist">
      {items.map((t) => <button key={t.id} role="tab" aria-selected={value === t.id} className="tab" onClick={() => onChange(t.id)}>{t.label}</button>)}
    </div>
  )
}

export function Section({ title, children, right, defaultOpen = true }: { title: string; children: React.ReactNode; right?: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="border-b border-border">
      <div className="flex items-center h-10 px-4">
        <button className="flex items-center gap-1.5 section-title hover:text-fg-muted" onClick={() => setOpen(!open)} aria-expanded={open}>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? '' : '-rotate-90'}`} />{title}
        </button>
        <div className="ml-auto">{right}</div>
      </div>
      {open && <div className="px-4 pb-4 space-y-3">{children}</div>}
    </section>
  )
}

export function EmptyState({ icon, title, text, action }: { icon: React.ReactNode; title: string; text?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 gap-3">
      <div className="w-12 h-12 rounded-xl grid place-items-center bg-elevated border border-border text-primary-soft [&>svg]:w-6 [&>svg]:h-6">{icon}</div>
      <div className="text-md font-semibold">{title}</div>
      {text && <div className="text-sm text-fg-muted max-w-sm leading-relaxed">{text}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

export const Kbd = ({ children }: { children: React.ReactNode }) => <kbd className="kbd">{children}</kbd>
export const Spinner = () => <span className="spinner inline-block" aria-label="Загрузка" />

// ------------------------------------------------------------------ waveform
export function Waveform({ peaks, color = 'rgb(255 255 255 / 0.6)', className = '' }: { peaks: number[]; color?: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const c = ref.current
    if (!c || !peaks.length) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.max(1, c.clientWidth), h = Math.max(1, c.clientHeight)
    c.width = w * dpr; c.height = h * dpr
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    g.clearRect(0, 0, w, h)
    g.fillStyle = color
    for (let x = 0; x < w; x += 2) {
      const v = peaks[Math.min(peaks.length - 1, Math.floor((x / w) * peaks.length))] ?? 0
      const bh = Math.max(1, v * h * 0.9)
      g.fillRect(x, (h - bh) / 2, 1.2, bh)
    }
  })
  return <canvas ref={ref} className={'w-full h-full block ' + className} />
}
const cache = new Map<string, Promise<number[]>>()
export function useWaveform(projectId: string, file?: string): number[] {
  const [peaks, setPeaks] = useState<number[]>([])
  useEffect(() => {
    if (!file) return
    const key = projectId + '/' + file
    if (!cache.has(key)) cache.set(key, window.studio.media.waveform(projectId, file))
    let live = true
    cache.get(key)!.then((p) => live && setPeaks(p))
    return () => { live = false }
  }, [projectId, file])
  return peaks
}

// ------------------------------------------------------------------ resizer
export function Splitter({ axis, onDrag, onDoubleClick, className = '' }: { axis: 'x' | 'y'; onDrag: (delta: number) => void; onDoubleClick?: () => void; className?: string }) {
  const last = useRef(0)
  return (
    <div role="separator" aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'} title="Потяните, чтобы изменить размер (двойной клик — по умолчанию)"
      onDoubleClick={onDoubleClick}
      onPointerDown={(e) => { last.current = axis === 'x' ? e.clientX : e.clientY; (e.target as HTMLElement).setPointerCapture(e.pointerId) }}
      onPointerMove={(e) => {
        if (!(e.target as HTMLElement).hasPointerCapture(e.pointerId)) return
        const cur = axis === 'x' ? e.clientX : e.clientY
        onDrag(cur - last.current); last.current = cur
      }}
      className={`group relative z-20 shrink-0 ${axis === 'x' ? 'w-1 cursor-col-resize' : 'h-1 cursor-row-resize'} ${className}`}>
      <div className={`absolute bg-primary/0 group-hover:bg-primary/60 transition-colors ${axis === 'x' ? 'inset-y-0 -left-0.5 -right-0.5' : 'inset-x-0 -top-0.5 -bottom-0.5'}`} />
    </div>
  )
}

// ------------------------------------------------------------------ overlays
export function Modal({ open, onClose, title, children, footer, width = 520, testId }: {
  open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; width?: number; testId?: string
}) {
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/60 backdrop-blur-[2px] anim-fade" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} data-testid={testId} className="anim-in bg-surface rounded-xl shadow-3 max-h-[88vh] flex flex-col" style={{ width: `min(${width}px, calc(100vw - 32px))` }}>
        <div className="flex items-center gap-3 px-5 pt-5 pb-3">
          <h2 className="text-lg font-semibold flex-1">{title}</h2>
          <button className="btn btn-ghost btn-icon btn-sm" aria-label="Закрыть" onClick={onClose}><X /></button>
        </div>
        <div className="px-5 pb-5 overflow-auto">{children}</div>
        {footer && <div className="flex justify-end gap-2 px-5 py-4 border-t border-border bg-sunken/40 rounded-b-xl">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

export function ConfirmHost() {
  const req = useUi((s) => s.confirm)
  const close = (v: boolean) => { req?.resolve(v); useUi.setState({ confirm: null }) }
  return (
    <Modal open={!!req} onClose={() => close(false)} title={req?.title ?? ''} width={440} testId="confirm"
      footer={<>
        <button className="btn" onClick={() => close(false)}>Отмена</button>
        <button autoFocus data-testid="confirm-ok" className={`btn ${req?.danger ? 'bg-danger/90 border-danger text-white hover:bg-danger' : 'btn-primary'}`} onClick={() => close(true)}>{req?.confirmLabel ?? 'Подтвердить'}</button>
      </>}>
      <p className="text-fg-muted leading-relaxed whitespace-pre-line">{req?.message}</p>
    </Modal>
  )
}

export function ContextMenuHost() {
  const menu = useUi((s) => s.menu)
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: 0, y: 0 })
  useLayoutEffect(() => {
    if (!menu || !ref.current) return
    const r = ref.current.getBoundingClientRect()
    setPos({ x: Math.min(menu.x, window.innerWidth - r.width - 8), y: Math.min(menu.y, window.innerHeight - r.height - 8) })
  }, [menu])
  useEffect(() => {
    if (!menu) return
    const close = () => useUi.setState({ menu: null })
    const k = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('pointerdown', close); window.addEventListener('keydown', k); window.addEventListener('blur', close)
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', k); window.removeEventListener('blur', close) }
  }, [menu])
  if (!menu) return null
  return createPortal(
    <div ref={ref} role="menu" data-testid="context-menu" onPointerDown={(e) => e.stopPropagation()} className="fixed z-[120] min-w-[200px] p-1 rounded-lg bg-elevated border border-border-strong shadow-3 anim-in" style={{ left: pos.x, top: pos.y }}>
      {menu.items.map((it, i) => (
        <button key={i} role="menuitem" disabled={it.disabled} onClick={() => { useUi.setState({ menu: null }); it.onClick() }}
          className={`w-full flex items-center gap-2.5 h-8 px-2.5 rounded-md text-left text-base disabled:opacity-40 [&>svg]:w-4 [&>svg]:h-4 ${it.danger ? 'text-danger hover:bg-danger/10' : 'text-fg hover:bg-primary/20'}`}>
          {it.icon}<span className="flex-1">{it.label}</span>{it.shortcut && <span className="text-xs text-fg-subtle">{it.shortcut}</span>}
        </button>
      ))}
    </div>,
    document.body
  )
}

/** One floating tooltip for every element with data-tip="…" (no clipping by overflow containers). */
export function TooltipLayer() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; below: boolean } | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const over = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest?.('[data-tip]') as HTMLElement | null
      clearTimeout(timer)
      if (!el) return setTip(null)
      timer = setTimeout(() => {
        const r = el.getBoundingClientRect()
        const below = r.top < 60
        setTip({ text: el.dataset.tip!, x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below })
      }, 350)
    }
    const hide = () => { clearTimeout(timer); setTip(null) }
    document.addEventListener('mouseover', over); document.addEventListener('pointerdown', hide); document.addEventListener('wheel', hide, { passive: true })
    return () => { document.removeEventListener('mouseover', over); document.removeEventListener('pointerdown', hide); document.removeEventListener('wheel', hide) }
  }, [])
  if (!tip) return null
  return createPortal(
    <div role="tooltip" className="fixed z-[130] pointer-events-none px-2 py-1 rounded-md bg-overlay border border-border-strong text-xs text-fg shadow-2 max-w-[260px] anim-fade"
      style={{ left: Math.max(8, Math.min(window.innerWidth - 8, tip.x)), top: tip.y, transform: `translate(-50%, ${tip.below ? '0' : '-100%'})` }}>{tip.text}</div>,
    document.body
  )
}

export function Toasts() {
  const toasts = useStore((s) => s.toasts)
  const dismiss = useStore((s) => s.dismiss)
  const icon = { info: <Info className="text-info" />, success: <CheckCircle2 className="text-success" />, warning: <AlertTriangle className="text-warning" />, error: <XCircle className="text-danger" /> }
  return createPortal(
    <div className="fixed bottom-5 right-5 z-[140] flex flex-col gap-2 w-[360px] max-w-[calc(100vw-40px)]" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} data-testid="toast" className="anim-in flex gap-3 items-start p-3 pr-2 rounded-lg bg-elevated border border-border-strong shadow-3">
          <span className="[&>svg]:w-[18px] [&>svg]:h-[18px] mt-px">{icon[t.kind]}</span>
          <div className="flex-1 text-sm leading-relaxed whitespace-pre-line text-fg">{t.text}</div>
          <button className="btn btn-ghost btn-icon btn-sm" aria-label="Закрыть уведомление" onClick={() => dismiss(t.id)}><X /></button>
        </div>
      ))}
    </div>,
    document.body
  )
}
