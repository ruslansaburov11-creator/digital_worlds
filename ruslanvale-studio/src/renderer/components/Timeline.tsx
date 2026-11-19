import React, { useRef, useState } from 'react'
import type { AudioClip } from '../../shared/types'
import { clipStart, findAsset, fmtTime, sceneStarts, totalDuration } from '../../shared/model'
import { useStore } from '../store'
import { usePlay } from '../playback'
import { Waveform, useWaveform } from './ui'

const LABEL_W = 88
const snap = (v: number) => Math.round(v * 10) / 10

type Drag =
  | { kind: 'scene-move'; id: string; startX: number; idx: number; dx: number }
  | { kind: 'scene-resize'; id: string; startX: number; base: number; dx: number }
  | { kind: 'clip-move'; id: string; startX: number; base: number; dx: number }
  | { kind: 'clip-resize'; id: string; startX: number; base: number; dx: number }
  | { kind: 'seek' }

function ClipBlock({ clip, pps, st, dragDx, selected, onDown, onResize }: {
  clip: AudioClip; pps: number; st: number; dragDx: number; selected: boolean
  onDown: (e: React.PointerEvent) => void; onResize: (e: React.PointerEvent) => void
}) {
  const project = useStore((s) => s.project)!
  const a = findAsset(project, clip.assetId)
  const peaks = useWaveform(project.id, a?.file)
  const color = clip.kind === 'music' ? 'bg-emerald-700/70 border-emerald-400' : 'bg-amber-700/70 border-amber-400'
  return (
    <div data-testid={`clip-${clip.kind}`} onPointerDown={onDown}
      className={`absolute top-1 bottom-1 rounded border overflow-hidden cursor-grab ${color} ${selected ? 'ring-2 ring-white' : ''}`}
      style={{ left: Math.max(0, st * pps + dragDx), width: Math.max(8, clip.duration * pps) }}>
      <div className="absolute inset-0 opacity-70"><Waveform peaks={peaks} /></div>
      <div className="relative text-[10px] px-1 truncate drop-shadow">{a?.name ?? 'файл удалён'}</div>
      <div onPointerDown={onResize} className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-white/40" />
    </div>
  )
}

export function Timeline() {
  const project = useStore((s) => s.project)
  const { sceneId, clipId, selectScene, selectClip, moveScene, updateScene, updateClip } = useStore()
  const time = usePlay((s) => s.time)
  const seek = usePlay((s) => s.seek)
  const [pps, setPps] = useState(40)
  const [drag, setDrag] = useState<Drag | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  if (!project) return null
  const scenes = project.scenes
  const starts = sceneStarts(scenes)
  const total = totalDuration(scenes)
  const clipEnd = Math.max(0, ...project.audioClips.map((c) => clipStart(c, scenes) + c.duration))
  const widthSec = Math.max(total, clipEnd) + 8
  const W = widthSec * pps

  const timeFromEvent = (e: { clientX: number }) => {
    const r = scroller.current!.getBoundingClientRect()
    return (e.clientX - r.left + scroller.current!.scrollLeft - LABEL_W) / pps
  }
  const begin = (d: Drag, e: React.PointerEvent) => {
    e.stopPropagation()
    ;(scroller.current as HTMLElement).setPointerCapture(e.pointerId)
    setDrag(d)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return
    if (drag.kind === 'seek') return seek(timeFromEvent(e))
    setDrag({ ...drag, dx: e.clientX - drag.startX } as Drag)
  }
  const onUp = () => {
    if (!drag) return
    const d = drag
    setDrag(null)
    if (d.kind === 'seek') return
    const dsec = d.dx / pps
    if (Math.abs(d.dx) < 3) {
      if (d.kind === 'scene-move') { selectScene(d.id); seek(starts[d.idx] + 0.01) }
      if (d.kind === 'clip-move') selectClip(d.id)
      return
    }
    if (d.kind === 'scene-resize') updateScene(d.id, { duration: Math.max(0.5, snap(d.base + dsec)) })
    if (d.kind === 'scene-move') {
      const center = starts[d.idx] + scenes[d.idx].duration / 2 + dsec
      let to = scenes.length - 1
      for (let k = 0; k < scenes.length; k++) if (center < starts[k] + scenes[k].duration / 2) { to = k; break }
      moveScene(d.idx, to)
      selectScene(d.id)
    }
    if (d.kind === 'clip-move') {
      const c = project.audioClips.find((x) => x.id === d.id)!
      const abs = Math.max(0, snap(d.base + dsec))
      if (c.kind === 'sfx') {
        let k = starts.findIndex((s, j) => abs >= s && abs < s + scenes[j].duration)
        if (k >= 0) updateClip(c.id, { anchorSceneId: scenes[k].id, start: snap(abs - starts[k]) })
        else updateClip(c.id, { anchorSceneId: undefined, start: abs })
      } else updateClip(c.id, { anchorSceneId: undefined, start: abs })
      selectClip(c.id)
    }
    if (d.kind === 'clip-resize') {
      const c = project.audioClips.find((x) => x.id === d.id)!
      const a = findAsset(project, c.assetId)
      const max = c.loop || !a ? 3600 : Math.max(0.1, a.duration - c.trimStart)
      updateClip(c.id, { duration: Math.min(max, Math.max(0.1, snap(d.base + dsec))) })
    }
  }

  const tick = pps >= 60 ? 1 : pps >= 25 ? 5 : 10
  const ticks: number[] = []
  for (let t = 0; t <= widthSec; t += tick) ticks.push(t)
  const rows: { key: string; label: string; clips?: 'music' | 'sfx' }[] = [
    { key: 'v', label: 'V1 Сцены' }, { key: 'voice', label: 'A1 Голос' }, { key: 'music', label: 'A2 Музыка', clips: 'music' }, { key: 'sfx', label: 'A3 SFX', clips: 'sfx' }
  ]
  const rowH = (k: string) => (k === 'v' ? 50 : 38)

  return (
    <div className="h-full flex flex-col bg-bg-1 border-t border-line min-w-0" data-testid="timeline">
      <div className="flex items-center gap-3 px-3 h-8 border-b border-line text-xs text-zinc-400">
        <span className="font-semibold uppercase tracking-wider text-[11px] text-zinc-500">Монтажная шкала</span>
        <span>Масштаб</span>
        <input type="range" min={10} max={120} value={pps} onChange={(e) => setPps(+e.target.value)} className="w-28 accent-[#7c5cff]" />
        <span className="ml-auto tabular-nums">{fmtTime(time)} / {fmtTime(total)} · сцен: {scenes.length}</span>
      </div>
      <div ref={scroller} className="flex-1 overflow-auto relative" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <div className="relative" style={{ width: W + LABEL_W, minHeight: '100%' }}>
          {/* ruler */}
          <div className="sticky top-0 z-20 h-6 bg-bg-2 border-b border-line" onPointerDown={(e) => { seek(timeFromEvent(e)); begin({ kind: 'seek' }, e) }}
            style={{ marginLeft: LABEL_W }}>
            {ticks.map((t) => (
              <div key={t} className="absolute top-0 bottom-0 border-l border-line text-[10px] text-zinc-500 pl-1" style={{ left: t * pps }}>{t}s</div>
            ))}
          </div>
          {rows.map((r) => (
            <div key={r.key} className="relative border-b border-line" style={{ height: rowH(r.key), marginLeft: 0 }}
              onPointerDown={(e) => { if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.bg) { seek(timeFromEvent(e)); begin({ kind: 'seek' }, e) } }}>
              <div className="sticky left-0 z-10 w-[88px] h-full bg-bg-2 border-r border-line text-[11px] text-zinc-400 px-2 flex items-center">{r.label}</div>
              <div data-bg="1" className="absolute top-0 bottom-0" style={{ left: LABEL_W, width: W }}>
                {r.key === 'v' && scenes.map((s, i) => {
                  const a = findAsset(project, s.mediaAssetId)
                  const dm = drag?.kind === 'scene-move' && drag.id === s.id ? drag.dx : 0
                  const dr = drag?.kind === 'scene-resize' && drag.id === s.id ? drag.dx / pps : 0
                  const w = Math.max(0.5, s.duration + dr) * pps
                  return (
                    <div key={s.id} data-testid="tl-scene" onPointerDown={(e) => begin({ kind: 'scene-move', id: s.id, startX: e.clientX, idx: i, dx: 0 }, e)}
                      className={`absolute top-1 bottom-1 rounded border overflow-hidden cursor-grab ${a?.kind === 'video' ? 'bg-sky-800/70 border-sky-400' : 'bg-violet-800/70 border-violet-400'} ${s.id === sceneId ? 'ring-2 ring-white' : ''}`}
                      style={{ left: starts[i] * pps + dm, width: w - 1, zIndex: dm ? 5 : 1, opacity: dm ? 0.8 : 1 }}>
                      {a?.kind === 'image' && <img src={window.studio.media.url(project.id, a.file)} className="absolute inset-0 w-full h-full object-cover opacity-40" draggable={false} />}
                      <div className="relative text-[11px] px-1.5 pt-0.5 truncate font-medium drop-shadow">{i + 1}. {s.title}</div>
                      <div className="relative text-[10px] px-1.5 text-zinc-300 truncate">{s.duration.toFixed(1)}с{i > 0 && s.transition.type !== 'none' ? ` · ${s.transition.type}` : ''}</div>
                      <div onPointerDown={(e) => begin({ kind: 'scene-resize', id: s.id, startX: e.clientX, base: s.duration, dx: 0 }, e)} className="absolute right-0 top-0 bottom-0 w-1.5 cursor-ew-resize bg-white/40" />
                    </div>
                  )
                })}
                {r.key === 'voice' && scenes.map((s, i) => {
                  const a = findAsset(project, s.voiceAssetId)
                  if (!a) return null
                  return (
                    <div key={s.id} className="absolute top-1 bottom-1 rounded border border-pink-400 bg-pink-800/60 overflow-hidden pointer-events-none"
                      style={{ left: starts[i] * pps, width: Math.min(a.duration, s.duration) * pps }}>
                      <div className="absolute inset-0"><VoiceWave projectId={project.id} file={a.file} /></div>
                      <div className="relative text-[10px] px-1 truncate">{a.name}</div>
                    </div>
                  )
                })}
                {r.clips && project.audioClips.filter((c) => c.kind === r.clips).map((c) => {
                  const dm = drag?.kind === 'clip-move' && drag.id === c.id ? drag.dx : 0
                  const dr = drag?.kind === 'clip-resize' && drag.id === c.id ? drag.dx / pps : 0
                  const st = clipStart(c, scenes)
                  return (
                    <ClipBlock key={c.id} clip={{ ...c, duration: Math.max(0.1, c.duration + dr) }} pps={pps} st={st} dragDx={dm} selected={c.id === clipId}
                      onDown={(e) => begin({ kind: 'clip-move', id: c.id, startX: e.clientX, base: st, dx: 0 }, e)}
                      onResize={(e) => begin({ kind: 'clip-resize', id: c.id, startX: e.clientX, base: c.duration, dx: 0 }, e)} />
                  )
                })}
              </div>
            </div>
          ))}
          {/* playhead */}
          <div className="absolute top-0 bottom-0 w-px bg-red-500 z-30 pointer-events-none" style={{ left: LABEL_W + time * pps }}>
            <div className="w-2.5 h-2.5 bg-red-500 -ml-[5px] rotate-45 -mt-0.5" />
          </div>
        </div>
      </div>
    </div>
  )
}

function VoiceWave({ projectId, file }: { projectId: string; file: string }) {
  const peaks = useWaveform(projectId, file)
  return <Waveform peaks={peaks} />
}
