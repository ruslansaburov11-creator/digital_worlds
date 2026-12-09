import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Maximize2, Minimize2, Pause, Play, SkipBack, SkipForward, ImageOff } from 'lucide-react'
import type { Project, Scene } from '../../shared/types'
import { effectiveTransition, findAsset, fmtTime, sceneStarts, totalDuration } from '../../shared/model'
import { useStore } from '../store'
import { cameraAt, engine, usePlay } from '../playback'
import { buildCues, CAPTION_LINE_RATIO, captionBottom, cueAt } from '../../shared/subtitles'

/** Caption overlay; geometry mirrors core/subtitles.toAss (size, outline and margins as fractions of frame height). */
function Captions({ project, time, width, height }: { project: Project; time: number; width: number; height: number }) {
  const st = project.subtitles
  const cues = useMemo(() => (st.enabled ? buildCues(project) : []), [st.enabled, st.maxWords, project.scenes, project.assets])
  const cue = cueAt(cues, time)
  if (!cue) return null
  const line = (height * st.size) / 100 // libass "font size" = full line height
  const ratio = CAPTION_LINE_RATIO[st.font] ?? 1.43
  const o = Math.max(1, line * 0.09)
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]
  return (
    <div data-testid="caption" className="absolute text-center pointer-events-none" style={{
      left: width * 0.08, right: width * 0.08, bottom: height * captionBottom(st),
      fontFamily: st.font === 'Oswald' ? "'RV Caption Oswald'" : "'RV Caption Inter'", fontWeight: st.font === 'Oswald' ? 700 : 800,
      fontSize: line / ratio, lineHeight: ratio, textWrap: 'balance', color: st.color, textShadow: dirs.map(([x, y]) => `${x * o}px ${y * o}px 0 ${st.outline}`).join(',')
    }}>{st.uppercase ? cue.text.toLocaleUpperCase('ru-RU') : cue.text}</div>
  )
}

function SceneLayer({ project, scene, progress, opacity, live }: { project: Project; scene: Scene; progress: number; opacity: number; live: boolean }) {
  const asset = scene.mediaSource === 'local' ? findAsset(project, scene.mediaAssetId) : undefined
  const cam = cameraAt(scene.camera, progress)
  const { brightness, contrast, saturation } = scene.color
  const videoRef = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    if (live && asset?.kind === 'video') {
      engine.video = videoRef.current
      engine.videoAssetDuration = asset.duration
      return () => { if (engine.video === videoRef.current) engine.video = null }
    }
  }, [live, asset?.id])
  const url = asset ? window.studio.media.url(project.id, asset.file) : ''
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ opacity }}>
      <div className="absolute inset-0" style={{
        transformOrigin: '0 0',
        transform: `scale(${cam.z}) translate(${-cam.left * 100}%, ${-cam.top * 100}%)`,
        filter: `brightness(${1 + brightness}) contrast(${contrast}) saturate(${saturation})`
      }}>
        {asset?.kind === 'image' && <img src={url} className="w-full h-full object-cover" draggable={false} />}
        {asset?.kind === 'video' && <video ref={videoRef} src={url} muted playsInline preload="auto" className="w-full h-full object-cover" />}
        {!asset && <div className="w-full h-full grid place-items-center bg-sunken text-fg-subtle"><div className="flex flex-col items-center gap-2 text-xs"><ImageOff className="w-6 h-6" />Медиа не привязано<span className="text-2xs">в экспорте — чёрный кадр</span></div></div>}
      </div>
    </div>
  )
}

export function fmtTC(sec: number): string {
  const s = Math.max(0, sec)
  const m = Math.floor(s / 60)
  const ss = Math.floor(s % 60)
  const ff = Math.floor((s - Math.floor(s)) * 30)
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`
}

export function Stage({ project, width, height }: { project: Project; width: number; height: number }) {
  const time = usePlay((s) => s.time)
  const scenes = project.scenes
  const starts = sceneStarts(scenes)
  const total = totalDuration(scenes)
  let i = scenes.findIndex((_, k) => time >= starts[k] && time < starts[k] + scenes[k].duration)
  if (i < 0) i = scenes.length ? (time >= total ? scenes.length - 1 : 0) : -1
  const scene = scenes[i]

  useEffect(() => {
    if (scene) {
      engine.videoSceneStart = starts[i]
      engine.sync(true)
    }
  }, [scene?.id, scene?.mediaAssetId])

  const box = { width, height }
  if (!scene) return <div style={box} className="grid place-items-center bg-sunken text-fg-subtle text-sm" data-testid="stage">Нет сцен — добавьте их в Script или Scene Studio</div>
  const local = time - starts[i]
  const tr = effectiveTransition(scenes, i)
  const fading = tr > 0 && local < tr
  const prev = fading ? scenes[i - 1] : null
  const prevProgress = prev ? (prev.duration + local) / (prev.duration + tr) : 0
  const durWithTail = scene.duration + (i + 1 < scenes.length ? effectiveTransition(scenes, i + 1) : 0)
  return (
    <div className="relative bg-black overflow-hidden shadow-[0_0_0_1px_rgb(255_255_255/0.06)]" data-testid="stage" style={box}>
      {prev && <SceneLayer project={project} scene={prev} progress={prevProgress} opacity={1} live={false} />}
      <SceneLayer project={project} scene={scene} progress={local / durWithTail} opacity={fading ? local / tr : 1} live />
      <Captions project={project} time={time} width={width} height={height} />
    </div>
  )
}

const ZOOMS = [{ v: 1, l: 'Вписать' }, { v: 0.75, l: '75%' }, { v: 0.5, l: '50%' }]

export function Preview() {
  const project = useStore((s) => s.project)
  const { time, playing, toggle, seek } = usePlay()
  const root = useRef<HTMLDivElement>(null)
  const area = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [zoom, setZoom] = useState(1)
  const [fs, setFs] = useState(false)
  useLayoutEffect(() => {
    if (!area.current) return
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    ro.observe(area.current)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const onFs = () => setFs(document.fullscreenElement === root.current)
    const toggleFs = () => { if (document.fullscreenElement) void document.exitFullscreen(); else void root.current?.requestFullscreen().catch(() => {}) }
    document.addEventListener('fullscreenchange', onFs)
    document.addEventListener('rv:fullscreen', toggleFs)
    return () => { document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('rv:fullscreen', toggleFs) }
  }, [])
  if (!project) return null
  const total = totalDuration(project.scenes)
  const starts = sceneStarts(project.scenes)
  const ar = project.format === '9:16' ? 9 / 16 : 16 / 9
  const pad = fs ? 0 : 16
  const availW = Math.max(0, size.w - pad * 2), availH = Math.max(0, size.h - pad * 2)
  let w = availW, h = w / ar
  if (h > availH) { h = availH; w = h * ar }
  w = Math.floor(w * zoom); h = Math.floor(h * zoom)
  const cur = (() => { let k = 0; starts.forEach((s, j) => { if (time >= s - 1e-6) k = j }); return k })()
  const jump = (d: number) => {
    if (!project.scenes.length) return
    const k = d < 0 ? (time - starts[cur] > 0.3 ? cur : Math.max(0, cur - 1)) : Math.min(project.scenes.length - 1, cur + 1)
    seek(starts[k]); useStore.getState().selectScene(project.scenes[k].id)
  }
  const pct = total ? (time / total) * 100 : 0
  return (
    <div ref={root} className="h-full flex flex-col bg-black/90" data-testid="preview">
      <div ref={area} className="flex-1 min-h-0 grid place-items-center bg-[#030205]" onDoubleClick={() => document.dispatchEvent(new CustomEvent('rv:fullscreen'))}>
        {size.w > 0 && <Stage project={project} width={w} height={h} />}
      </div>
      <div className="shrink-0 px-3 pt-2 pb-2.5 bg-surface border-t border-border">
        {/* progress with scene markers */}
        <div className="relative h-4 group mb-1.5" data-tip="Позиция воспроизведения">
          <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-1 rounded-full bg-border-strong overflow-hidden">
            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          {total > 0 && starts.slice(1).map((s, k) => <div key={k} className="absolute top-1/2 -translate-y-1/2 w-px h-2 bg-fg-subtle/70" style={{ left: `${(s / total) * 100}%` }} />)}
          <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-fg shadow-[0_0_0_3px_rgb(var(--primary)/0.4)] pointer-events-none" style={{ left: `${pct}%` }} />
          <input aria-label="Позиция" type="range" className="absolute inset-0 w-full opacity-0 cursor-pointer" min={0} max={Math.max(0.1, total)} step={1 / 30} value={time} onChange={(e) => seek(parseFloat(e.target.value))} />
        </div>
        <div className="flex items-center gap-1">
          <button className="btn btn-ghost btn-icon btn-sm" data-tip="Предыдущая сцена (↑)" aria-label="Предыдущая сцена" onClick={() => jump(-1)} disabled={!total}><SkipBack /></button>
          <button data-testid="play" className="btn btn-primary btn-icon w-9 h-9 rounded-full" data-tip={playing ? 'Пауза (Пробел)' : 'Воспроизвести (Пробел)'} aria-label={playing ? 'Пауза' : 'Воспроизвести'} onClick={toggle} disabled={!total}>
            {playing ? <Pause className="fill-current" /> : <Play className="fill-current ml-0.5" />}</button>
          <button className="btn btn-ghost btn-icon btn-sm" data-tip="Следующая сцена (↓)" aria-label="Следующая сцена" onClick={() => jump(1)} disabled={!total}><SkipForward /></button>
          <div className="ml-2 font-mono text-sm tabular whitespace-nowrap" data-testid="timecode"><span className="text-fg">{fmtTC(time)}</span><span className="text-fg-subtle"> / {fmtTC(total)}</span></div>
          <div className="ml-auto flex items-center gap-1">
            <select aria-label="Масштаб предпросмотра" data-tip="Масштаб кадра" className="select h-7 w-[96px] text-sm" value={zoom} onChange={(e) => setZoom(+e.target.value)}>
              {ZOOMS.map((z) => <option key={z.v} value={z.v}>{z.l}</option>)}
            </select>
            <button className="btn btn-ghost btn-icon btn-sm" data-tip="Полный экран (F)" aria-label="Полный экран" onClick={() => document.dispatchEvent(new CustomEvent('rv:fullscreen'))}>{fs ? <Minimize2 /> : <Maximize2 />}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
