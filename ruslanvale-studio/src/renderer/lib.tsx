import React, { useState } from 'react'
import type { MediaAsset, MediaKind } from '../shared/types'
import { useStore } from './store'
import { engine } from './playback'

export async function pickAndAdd(kind: MediaKind, multiple = true): Promise<MediaAsset[]> {
  const { project, addAssets, say } = useStore.getState()
  if (!project) return []
  const r = await window.studio.media.pick(project.id, kind, multiple)
  if (r.errors.length) say(r.errors.join('\n'), 'error')
  if (r.assets.length) { addAssets(r.assets); say(`Импортировано файлов: ${r.assets.length}`) }
  return r.assets
}

export function DropZone({ kinds, children, className = '' }: { kinds: MediaKind[]; children: React.ReactNode; className?: string }) {
  const [over, setOver] = useState(false)
  return (
    <div className={`${className} ${over ? 'outline outline-2 outline-dashed outline-accent' : ''}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={async (e) => {
        setOver(false)
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        const { project, addAssets, say } = useStore.getState()
        if (!project) return
        const paths = [...e.dataTransfer.files].map((f) => window.studio.media.pathFor(f)).filter(Boolean)
        const r = await window.studio.media.importPaths(project.id, paths)
        const ok = r.assets.filter((a) => kinds.includes(a.kind))
        if (ok.length) addAssets(ok)
        const errs = [...r.errors, ...(r.assets.length !== ok.length ? ['Часть файлов пропущена: неподходящий тип для этого раздела'] : [])]
        if (errs.length) say(errs.join('\n'), 'error')
      }}>
      {children}
    </div>
  )
}

export function AudioPreviewButton({ file, volume = 1 }: { file: string; volume?: number }) {
  const [on, setOn] = useState(false)
  const project = useStore((s) => s.project)!
  return (
    <button className="btn btn-sm" title="Предпрослушивание" data-testid="audition" onClick={() => {
      if (on) { engine.stopFile(); setOn(false); return }
      const el = engine.playFile(window.studio.media.url(project.id, file), volume)
      setOn(true)
      el.onended = () => setOn(false)
    }}>{on ? '■' : '▶'}</button>
  )
}

export const fmtDur = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
