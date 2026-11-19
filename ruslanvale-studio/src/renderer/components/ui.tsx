import React, { useEffect, useState } from 'react'

export function NumField({ value, onChange, min, max, step = 0.1, unit, className = '', testId }: {
  value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; unit?: string; className?: string; testId?: string
}) {
  const [text, setText] = useState(String(round(value)))
  useEffect(() => setText(String(round(value))), [value])
  const commit = (t: string) => {
    let v = parseFloat(t.replace(',', '.'))
    if (!isFinite(v)) return setText(String(round(value)))
    if (min !== undefined) v = Math.max(min, v)
    if (max !== undefined) v = Math.min(max, v)
    onChange(v)
    setText(String(round(v)))
  }
  return (
    <span className={'relative inline-block ' + className}>
      <input
        data-testid={testId} className="field pr-7 tabular-nums" value={text} inputMode="decimal"
        onChange={(e) => setText(e.target.value)} onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          if (e.key === 'ArrowUp') { e.preventDefault(); commit(String(value + step)) }
          if (e.key === 'ArrowDown') { e.preventDefault(); commit(String(value - step)) }
        }}
      />
      {unit && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 text-xs pointer-events-none">{unit}</span>}
    </span>
  )
}
const round = (n: number) => Math.round(n * 1000) / 1000

export function Slider({ label, value, onChange, min, max, step = 0.01, fmt }: {
  label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; fmt?: (v: number) => string
}) {
  return (
    <label className="block mb-2">
      <span className="flex justify-between text-xs text-zinc-400"><span>{label}</span><span className="tabular-nums">{fmt ? fmt(value) : value.toFixed(2)}</span></span>
      <input type="range" className="w-full accent-[#7c5cff]" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  )
}

export function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="border-b border-line">
      <div className="flex items-center justify-between"><div className="panel-title">{title}</div>{right}</div>
      <div className="px-3 pb-3">{children}</div>
    </div>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="text-zinc-500 text-center py-10 px-6 leading-relaxed">{children}</div>
}

export function Waveform({ peaks, className = '' }: { peaks: number[]; className?: string }) {
  const ref = React.useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const w = (c.width = c.clientWidth || 200)
    const h = (c.height = c.clientHeight || 30)
    const g = c.getContext('2d')!
    g.clearRect(0, 0, w, h)
    g.fillStyle = 'rgba(255,255,255,0.55)'
    for (let x = 0; x < w; x++) {
      const v = peaks[Math.min(peaks.length - 1, Math.floor((x / w) * peaks.length))] ?? 0
      const bh = Math.max(1, v * h)
      g.fillRect(x, (h - bh) / 2, 1, bh)
    }
  }, [peaks])
  return <canvas ref={ref} className={'w-full h-full ' + className} />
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
