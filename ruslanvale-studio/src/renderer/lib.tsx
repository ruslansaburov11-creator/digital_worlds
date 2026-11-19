import React, { useEffect, useState } from 'react'
import { Pause, Play, Upload } from 'lucide-react'
import type { MediaAsset, MediaKind } from '../shared/types'
import { useStore } from './store'
import { engine } from './playback'

export async function pickAndAdd(kind: MediaKind, multiple = true): Promise<MediaAsset[]> {
  const { project, addAssets, say } = useStore.getState()
  if (!project) return []
  const r = await window.studio.media.pick(project.id, kind, multiple)
  if (r.errors.length) say(r.errors.join('\n'), 'error')
  if (r.assets.length) { addAssets(r.assets); say(`Импортировано файлов: ${r.assets.length}`, 'success') }
  return r.assets
}

/** Wraps a module; accepts files dropped from Finder and shows a clear drop target. */
export function DropZone({ kinds, children, className = '', label }: { kinds: MediaKind[]; children: React.ReactNode; className?: string; label: string }) {
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  return (
    <div className={`relative ${className}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
      onDrop={async (e) => {
        setOver(false)
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        const { project, addAssets, say } = useStore.getState()
        if (!project) return
        const paths = [...e.dataTransfer.files].map((f) => window.studio.media.pathFor(f)).filter(Boolean)
        setBusy(true)
        try {
          const r = await window.studio.media.importPaths(project.id, paths)
          const ok = r.assets.filter((a) => kinds.includes(a.kind))
          if (ok.length) { addAssets(ok); say(`Импортировано файлов: ${ok.length}`, 'success') }
          const errs = [...r.errors, ...(r.assets.length !== ok.length ? ['Часть файлов пропущена: неподходящий тип для этого раздела'] : [])]
          if (errs.length) say(errs.join('\n'), 'error')
        } finally { setBusy(false) }
      }}>
      {children}
      {(over || busy) && (
        <div className="absolute inset-3 z-40 rounded-xl border-2 border-dashed border-primary bg-primary/10 backdrop-blur-[1px] grid place-items-center pointer-events-none anim-fade">
          <div className="flex flex-col items-center gap-2 text-primary-soft">
            {busy ? <span className="spinner" /> : <Upload className="w-7 h-7" />}
            <span className="font-semibold">{busy ? 'Импорт файлов…' : label}</span>
          </div>
        </div>
      )}
    </div>
  )
}

/** Play/stop toggle for auditioning a file outside the timeline. */
export function AudioPreviewButton({ file, volume = 1, size = 'sm' }: { file: string; volume?: number; size?: 'sm' | 'md' }) {
  const [on, setOn] = useState(false)
  const project = useStore((s) => s.project)!
  useEffect(() => () => { if (on) engine.stopFile() }, [on])
  return (
    <button className={`btn btn-icon ${size === 'sm' ? 'btn-sm' : ''} rounded-full ${on ? 'btn-active' : ''}`} data-tip={on ? 'Остановить' : 'Прослушать'} aria-label={on ? 'Остановить' : 'Прослушать'} data-testid="audition"
      onClick={(e) => {
        e.stopPropagation()
        if (on) { engine.stopFile(); setOn(false); return }
        const el = engine.playFile(window.studio.media.url(project.id, file), volume)
        setOn(true)
        el.onended = () => setOn(false)
        el.onpause = () => setOn(false)
      }}>{on ? <Pause className="fill-current" /> : <Play className="fill-current ml-px" />}</button>
  )
}

export const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
