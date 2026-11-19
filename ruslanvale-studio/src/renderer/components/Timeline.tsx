import React, { useEffect, useRef, useState } from 'react'
import { Clapperboard, Copy, Crosshair, Mic, Minus, Music2, Plus, Scan, Trash2, Waves, Timer, MoveHorizontal } from 'lucide-react'
import type { AudioClip } from '../../shared/types'
import { clipStart, findAsset, sceneStarts, totalDuration } from '../../shared/model'
import { useStore } from '../store'
import { usePlay } from '../playback'
import { confirmDialog, openMenu } from '../ui-store'
import { Waveform, useWaveform } from './ui'
import { fmtTC } from './Preview'

const HEAD_W = 148
const RULER_H = 26
const snap = (v: number) => Math.round(v * 10) / 10

type Drag =
  | { kind: 'scene-move'; id: string; startX: number; idx: number; dx: number }
  | { kind: 'scene-resize'; id: string; startX: number; base: number; dx: number }
  | { kind: 'clip-move'; id: string; startX: number; base: number; dx: number }
  | { kind: 'clip-resize'; id: string; startX: number; base: number; dx: number }
  | { kind: 'seek' }

const TRACKS = [
  { key: 'v', label: 'Видео', sub: 'Сцены', icon: <Clapperboard />, color: 'track-video', h: 64 },
  { key: 'voice', label: 'Голос', sub: 'Озвучка сцен', icon: <Mic />, color: 'track-voice', h: 44 },
  { key: 'music', label: 'Музыка', sub: 'Фон', icon: <Music2 />, color: 'track-music', h: 44 },
  { key: 'sfx', label: 'Эффекты', sub: 'SFX', icon: <Waves />, color: 'track-sfx', h: 44 }
] as const

function FadeRamps({ clip, pps }: { clip: AudioClip; pps: number }) {
  const w = clip.duration * pps
  const fi = Math.min(w, clip.fadeIn * pps), fo = Math.min(w, clip.fadeOut * pps)
  if (!fi && !fo) return null
  return (
    <svg className="absolute inset-0 w-full h-full pointer-events-none" preserveAspectRatio="none" viewBox={`0 0 ${Math.max(1, w)} 100`}>
      {fi > 0 && <path d={`M0 0 L${fi} 0 L0 100 Z`} fill="rgb(0 0 0 / 0.45)" />}
      {fi > 0 && <line x1="0" y1="100" x2={fi} y2="0" stroke="rgb(255 255 255 / 0.7)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
      {fo > 0 && <path d={`M${w} 0 L${w - fo} 0 L${w} 100 Z`} fill="rgb(0 0 0 / 0.45)" />}
      {fo > 0 && <line x1={w - fo} y1="0" x2={w} y2="100" stroke="rgb(255 255 255 / 0.7)" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
    </svg>
  )
}

function ClipBlock({ clip, pps, st, dragDx, dragging, selected, onDown, onResize, onMenu }: {
  clip: AudioClip; pps: number; st: number; dragDx: number; dragging: boolean; selected: boolean
  onDown: (e: React.PointerEvent) => void; onResize: (e: React.PointerEvent) => void; onMenu: (e: React.MouseEvent) => void
}) {
  const project = useStore((s) => s.project)!
  const a = findAsset(project, clip.assetId)
  const peaks = useWaveform(project.id, a?.file)
  const c = clip.kind === 'music' ? 'track-music' : 'track-sfx'
  return (
    <div data-testid={`clip-${clip.kind}`} onPointerDown={onDown} onContextMenu={onMenu}
      className={`absolute top-1.5 bottom-1.5 rounded-md overflow-hidden cursor-grab active:cursor-grabbing transition-[filter,box-shadow] hover:brightness-125
        ${selected ? 'shadow-[0_0_0_2px_rgb(var(--fg)),0_0_16px_-2px_rgb(var(--' + c + '))]' : 'shadow-[inset_0_0_0_1px_rgb(var(--' + c + ')/0.8)]'} ${dragging ? 'opacity-80 z-10' : ''}`}
      style={{ left: Math.max(0, st * pps + dragDx), width: Math.max(8, clip.duration * pps), background: `rgb(var(--${c}) / 0.28)` }}>
      <div className="absolute inset-x-0 top-3 bottom-0"><Waveform peaks={peaks} color={`rgb(var(--${c}))`} /></div>
      <FadeRamps clip={clip} pps={pps} />
      <div className="relative flex items-center gap-1 px-1.5 h-4 text-2xs font-semibold text-fg truncate bg-black/25">
        {clip.loop && <span data-tip="Зациклено">↻</span>}<span className="truncate">{a?.name ?? 'файл отсутствует'}</span>
      </div>
      <div onPointerDown={onResize} data-tip="Длительность клипа" className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/40 border-r-2 border-white/50" />
    </div>
  )
}

function SceneThumb({ projectId, file, kind }: { projectId: string; file: string; kind: 'image' | 'video' }) {
  const url = window.studio.media.url(projectId, file)
  if (kind === 'image') return <div className="absolute inset-0 opacity-60" style={{ backgroundImage: `url("${url}")`, backgroundSize: 'auto 100%', backgroundRepeat: 'repeat-x' }} />
  return <video src={url} muted preload="metadata" className="absolute inset-0 w-full h-full object-cover opacity-60 pointer-events-none" />
}

export function Timeline() {
  const project = useStore((s) => s.project)
  const { sceneId, clipId, selectScene, selectClip, moveScene, updateScene, updateClip, removeClip, removeScene, duplicateScene, addClip, addScene, setModule } = useStore()
  const time = usePlay((s) => s.time)
  const seek = usePlay((s) => s.seek)
  const [pps, setPps] = useState(48)
  const [drag, setDrag] = useState<Drag | null>(null)
  const scroller = useRef<HTMLDivElement>(null)

  // keep the playhead visible while playing
  useEffect(() => {
    const el = scroller.current
    if (!el || drag) return
    const x = HEAD_W + time * pps
    if (x > el.scrollLeft + el.clientWidth - 40) el.scrollLeft = x - HEAD_W - 40
    else if (x < el.scrollLeft + HEAD_W) el.scrollLeft = Math.max(0, x - HEAD_W - 40)
  }, [time, pps])

  if (!project) return null
  const scenes = project.scenes
  const starts = sceneStarts(scenes)
  const total = totalDuration(scenes)
  const clipEnd = Math.max(0, ...project.audioClips.map((c) => clipStart(c, scenes) + c.duration))
  const widthSec = Math.max(total, clipEnd, 10) + 6
  const W = widthSec * pps

  const fit = () => { const el = scroller.current; if (el) setPps(Math.max(6, Math.min(200, (el.clientWidth - HEAD_W - 30) / Math.max(1, Math.max(total, clipEnd))))) }
  const zoomBy = (f: number) => setPps((p) => Math.max(6, Math.min(200, p * f)))
  const timeFromEvent = (e: { clientX: number }) => {
    const r = scroller.current!.getBoundingClientRect()
    return (e.clientX - r.left + scroller.current!.scrollLeft - HEAD_W) / pps
  }
  const begin = (d: Drag, e: React.PointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    scroller.current!.setPointerCapture(e.pointerId)
    setDrag(d)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag) return
    if (drag.kind === 'seek') return seek(timeFromEvent(e))
    setDrag({ ...drag, dx: e.clientX - drag.startX } as Drag)
  }

  // target index while dragging a scene
  const dropIndex = (() => {
    if (drag?.kind !== 'scene-move' || Math.abs(drag.dx) < 3) return null
    const center = starts[drag.idx] + scenes[drag.idx].duration / 2 + drag.dx / pps
    let to = scenes.length - 1
    for (let k = 0; k < scenes.length; k++) if (center < starts[k] + scenes[k].duration / 2) { to = k; break }
    return to
  })()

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
    if (d.kind === 'scene-move' && dropIndex !== null) { moveScene(d.idx, dropIndex); selectScene(d.id) }
    if (d.kind === 'clip-move') moveClipTo(d.id, Math.max(0, snap(d.base + dsec)))
    if (d.kind === 'clip-resize') {
      const c = project.audioClips.find((x) => x.id === d.id)!
      const a = findAsset(project, c.assetId)
      const max = c.loop || !a ? 3600 : Math.max(0.1, a.duration - c.trimStart)
      updateClip(c.id, { duration: Math.min(max, Math.max(0.1, snap(d.base + dsec))) })
    }
  }
  function moveClipTo(id: string, abs: number) {
    const c = project!.audioClips.find((x) => x.id === id)!
    if (c.kind === 'sfx') {
      const k = starts.findIndex((s, j) => abs >= s && abs < s + scenes[j].duration)
      if (k >= 0) updateClip(c.id, { anchorSceneId: scenes[k].id, start: snap(abs - starts[k]) })
      else updateClip(c.id, { anchorSceneId: undefined, start: abs })
    } else updateClip(c.id, { anchorSceneId: undefined, start: abs })
    selectClip(c.id)
  }

  const sceneMenu = (e: React.MouseEvent, i: number) => {
    const s = scenes[i]
    const voice = findAsset(project, s.voiceAssetId)
    selectScene(s.id)
    openMenu(e, [
      { label: 'Перейти к началу сцены', icon: <Crosshair />, onClick: () => seek(starts[i]) },
      { label: 'Дублировать', icon: <Copy />, shortcut: '⌘D', onClick: () => duplicateScene(s.id) },
      { label: 'Длительность = озвучке', icon: <Timer />, disabled: !voice, onClick: () => voice && updateScene(s.id, { duration: Math.max(0.5, Math.round(voice.duration * 10) / 10 + 0.2) }) },
      { label: 'Открыть в Visual Studio', icon: <Scan />, onClick: () => setModule('visual') },
      { label: 'Удалить сцену…', icon: <Trash2 />, danger: true, shortcut: 'Del', onClick: async () => {
        if (await confirmDialog({ title: `Удалить сцену ${i + 1}?`, message: `«${s.title}» и привязанные к ней эффекты будут удалены.`, confirmLabel: 'Удалить', danger: true })) removeScene(s.id)
      } }
    ])
  }
  const clipMenu = (e: React.MouseEvent, c: AudioClip) => {
    selectClip(c.id)
    openMenu(e, [
      { label: 'Переместить к курсору', icon: <MoveHorizontal />, onClick: () => moveClipTo(c.id, snap(usePlay.getState().time)) },
      { label: 'Дублировать', icon: <Copy />, onClick: () => { const { id: _id, ...rest } = c; addClip({ ...rest, anchorSceneId: undefined, start: snap(clipStart(c, scenes) + c.duration) }) } },
      { label: 'Удалить клип', icon: <Trash2 />, danger: true, shortcut: 'Del', onClick: () => removeClip(c.id) }
    ])
  }

  // ruler ticks
  const major = pps >= 90 ? 1 : pps >= 40 ? 2 : pps >= 20 ? 5 : pps >= 9 ? 10 : 30
  const minor = major / (major >= 5 ? 5 : 4)
  const ticks: { t: number; major: boolean }[] = []
  for (let t = 0; t <= widthSec + 1e-6; t += minor) ticks.push({ t: Math.round(t * 1000) / 1000, major: Math.abs(t / major - Math.round(t / major)) < 1e-6 })
  const playheadX = HEAD_W + time * pps

  return (
    <div className="h-full flex flex-col bg-surface border-t border-border min-w-0" data-testid="timeline" aria-label="Монтажная шкала">
      {/* toolbar */}
      <div className="flex items-center gap-2 px-3 h-10 border-b border-border shrink-0">
        <span className="section-title">Монтажная шкала</span>
        <span className="text-xs text-fg-subtle ml-1">{scenes.length} сцен · {fmtTC(total)}</span>
        <button className="btn btn-ghost btn-sm ml-2" data-tip="Добавить сцену в конец" onClick={() => addScene()}><Plus />Сцена</button>
        <div className="ml-auto flex items-center gap-1">
          <button className="btn btn-ghost btn-icon btn-sm" aria-label="Уменьшить масштаб" data-tip="Уменьшить (Ctrl + колесо)" onClick={() => zoomBy(1 / 1.4)}><Minus /></button>
          <input aria-label="Масштаб шкалы" type="range" className="range w-28" min={6} max={200} value={pps} style={{ ['--p' as any]: `${((pps - 6) / 194) * 100}%` }} onChange={(e) => setPps(+e.target.value)} />
          <button className="btn btn-ghost btn-icon btn-sm" aria-label="Увеличить масштаб" data-tip="Увеличить (Ctrl + колесо)" onClick={() => zoomBy(1.4)}><Plus /></button>
          <button className="btn btn-ghost btn-sm" data-tip="Показать весь проект" onClick={fit}><Scan />Вписать</button>
        </div>
      </div>
      <div ref={scroller} className="flex-1 overflow-auto relative" onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        onWheel={(e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15) } }}>
        <div className="relative" style={{ width: W + HEAD_W, minHeight: '100%' }}>
          {/* ruler */}
          <div className="sticky top-0 z-30 flex" style={{ height: RULER_H }}>
            <div className="sticky left-0 z-10 shrink-0 bg-surface border-b border-r border-border" style={{ width: HEAD_W }} />
            <div className="relative flex-1 bg-surface border-b border-border cursor-pointer" onPointerDown={(e) => { seek(timeFromEvent(e)); begin({ kind: 'seek' }, e) }}>
              {ticks.map(({ t, major: mj }) => (
                <div key={t} className={`absolute bottom-0 w-px ${mj ? 'h-2.5 bg-fg-subtle' : 'h-1.5 bg-border-strong'}`} style={{ left: t * pps }}>
                  {mj && <span className="absolute bottom-2.5 left-1 text-2xs text-fg-subtle tabular whitespace-nowrap">{fmtTC(t).slice(0, 5)}</span>}
                </div>
              ))}
              <div className="absolute top-0 bottom-0 pointer-events-none" style={{ left: time * pps }}>
                <div className="absolute -translate-x-1/2 bottom-0 w-3 h-3.5 bg-playhead [clip-path:polygon(0_0,100%_0,100%_60%,50%_100%,0_60%)]" />
              </div>
            </div>
          </div>
          {/* tracks */}
          {TRACKS.map((tr) => (
            <div key={tr.key} className="relative flex border-b border-border" style={{ height: tr.h }}>
              <div className="sticky left-0 z-20 shrink-0 flex items-center gap-2.5 px-3 bg-surface border-r border-border" style={{ width: HEAD_W }}>
                <span className="w-1 self-stretch my-2 rounded-full" style={{ background: `rgb(var(--${tr.color}))` }} />
                <span className="[&>svg]:w-4 [&>svg]:h-4 text-fg-muted">{tr.icon}</span>
                <div className="min-w-0 leading-tight"><div className="text-sm font-medium truncate">{tr.label}</div><div className="text-2xs text-fg-subtle truncate">{tr.sub}</div></div>
              </div>
              <div data-bg="1" className="relative flex-1 bg-bg/50 hover:bg-bg/30 transition-colors"
                onPointerDown={(e) => { if ((e.target as HTMLElement).dataset.bg) { seek(timeFromEvent(e)); begin({ kind: 'seek' }, e) } }}>
                {tr.key === 'v' && scenes.length === 0 && <div className="absolute inset-0 flex items-center pl-4 text-xs text-fg-subtle pointer-events-none">Сцен пока нет — разбейте сценарий в Script Studio или нажмите «+ Сцена»</div>}
                {tr.key === 'v' && scenes.map((s, i) => {
                  const a = findAsset(project, s.mediaAssetId)
                  const moving = drag?.kind === 'scene-move' && drag.id === s.id && Math.abs(drag.dx) >= 3
                  const dm = moving ? (drag as any).dx : 0
                  const dr = drag?.kind === 'scene-resize' && drag.id === s.id ? drag.dx / pps : 0
                  const dur = Math.max(0.5, s.duration + dr)
                  const sel = s.id === sceneId
                  return (
                    <div key={s.id} data-testid="tl-scene" onPointerDown={(e) => begin({ kind: 'scene-move', id: s.id, startX: e.clientX, idx: i, dx: 0 }, e)}
                      onContextMenu={(e) => sceneMenu(e, i)}
                      className={`group absolute top-1.5 bottom-1.5 rounded-md overflow-hidden cursor-grab active:cursor-grabbing bg-elevated transition-[filter,box-shadow] hover:brightness-110
                        ${sel ? 'shadow-[0_0_0_2px_rgb(var(--primary-soft)),0_0_18px_-2px_rgb(var(--primary))]' : 'shadow-[inset_0_0_0_1px_rgb(var(--track-video)/0.55)]'} ${moving ? 'opacity-75 z-20 shadow-3' : ''}`}
                      style={{ left: starts[i] * pps + dm + 1, width: Math.max(6, dur * pps - 2) }}>
                      {a && a.kind !== 'audio' ? <SceneThumb projectId={project.id} file={a.file} kind={a.kind} /> : <div className="absolute inset-0 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(255_255_255/0.03)_6px_12px)]" />}
                      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-transparent to-black/50" />
                      <div className="absolute left-0 top-0 bottom-0 w-[3px]" style={{ background: 'rgb(var(--track-video))' }} />
                      <div className="relative flex items-center gap-1 px-2 pt-1 text-xs font-semibold truncate"><span className="text-primary-soft">{i + 1}</span><span className="truncate">{s.title}</span></div>
                      <div className="absolute bottom-1 left-2 right-3 flex items-center gap-1.5 text-2xs text-fg-muted">
                        <span className="tabular">{dur.toFixed(1)}с</span>
                        {!a && <span className="text-warning" data-tip="Нет медиа">●</span>}
                      </div>
                      {i > 0 && s.transition.type !== 'none' && <div data-tip={`Переход: ${s.transition.type}, ${s.transition.duration}с`} className="absolute -left-0.5 top-1/2 -translate-y-1/2 w-2.5 h-2.5 rotate-45 bg-primary-soft border border-black/40" />}
                      <div onPointerDown={(e) => begin({ kind: 'scene-resize', id: s.id, startX: e.clientX, base: s.duration, dx: 0 }, e)} data-tip="Потяните, чтобы изменить длительность"
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize opacity-0 group-hover:opacity-100 bg-white/30 border-r-2 border-white/80" />
                    </div>
                  )
                })}
                {tr.key === 'v' && dropIndex !== null && (
                  <div className="absolute top-0 bottom-0 w-0.5 bg-primary-soft shadow-[0_0_10px_rgb(var(--primary))] z-30 pointer-events-none"
                    style={{ left: (dropIndex > (drag as any).idx ? starts[dropIndex] + scenes[dropIndex].duration : starts[dropIndex]) * pps }} />
                )}
                {tr.key === 'voice' && scenes.map((s, i) => {
                  const a = findAsset(project, s.voiceAssetId)
                  if (!a) return null
                  const over = a.duration > s.duration + 0.05
                  return <VoiceBlock key={s.id} projectId={project.id} file={a.file} name={a.name} left={starts[i] * pps + 1} width={Math.max(6, Math.min(a.duration, s.duration) * pps - 2)}
                    selected={s.id === sceneId} over={over} onClick={() => { selectScene(s.id); seek(starts[i]) }} />
                })}
                {(tr.key === 'music' || tr.key === 'sfx') && project.audioClips.filter((c) => c.kind === tr.key).map((c) => {
                  const moving = drag?.kind === 'clip-move' && drag.id === c.id
                  const dr = drag?.kind === 'clip-resize' && drag.id === c.id ? drag.dx / pps : 0
                  const st = clipStart(c, scenes)
                  return (
                    <ClipBlock key={c.id} clip={{ ...c, duration: Math.max(0.1, c.duration + dr) }} pps={pps} st={st} dragDx={moving ? (drag as any).dx : 0} dragging={moving}
                      selected={c.id === clipId} onMenu={(e) => clipMenu(e, c)}
                      onDown={(e) => begin({ kind: 'clip-move', id: c.id, startX: e.clientX, base: st, dx: 0 }, e)}
                      onResize={(e) => begin({ kind: 'clip-resize', id: c.id, startX: e.clientX, base: c.duration, dx: 0 }, e)} />
                  )
                })}
              </div>
            </div>
          ))}
          {/* end-of-video marker */}
          {total > 0 && <div className="absolute bottom-0 w-px bg-fg-subtle/40 pointer-events-none" style={{ left: HEAD_W + total * pps, top: RULER_H }} />}
          {/* playhead line */}
          <div className="absolute bottom-0 w-px bg-playhead z-20 pointer-events-none shadow-[0_0_6px_rgb(var(--primary-soft))]" style={{ left: playheadX, top: RULER_H }} />
        </div>
      </div>
    </div>
  )
}

function VoiceBlock({ projectId, file, name, left, width, selected, over, onClick }: { projectId: string; file: string; name: string; left: number; width: number; selected: boolean; over: boolean; onClick: () => void }) {
  const peaks = useWaveform(projectId, file)
  return (
    <div onPointerDown={(e) => { e.stopPropagation(); onClick() }} data-tip={over ? 'Озвучка длиннее сцены — будет обрезана' : `${name} · клик — выбрать сцену`}
      className={`absolute top-1.5 bottom-1.5 rounded-md overflow-hidden cursor-pointer hover:brightness-125 ${selected ? 'shadow-[0_0_0_2px_rgb(var(--fg))]' : 'shadow-[inset_0_0_0_1px_rgb(var(--track-voice)/0.8)]'}`}
      style={{ left, width, background: 'rgb(var(--track-voice) / 0.25)' }}>
      <div className="absolute inset-x-0 top-3 bottom-0"><Waveform peaks={peaks} color="rgb(var(--track-voice))" /></div>
      <div className="relative px-1.5 h-4 text-2xs font-semibold truncate bg-black/25">{over && <span className="text-warning mr-1">⚠</span>}{name}</div>
    </div>
  )
}
