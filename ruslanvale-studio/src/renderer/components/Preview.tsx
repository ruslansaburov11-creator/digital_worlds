import React, { useEffect, useRef } from 'react'
import type { Project, Scene } from '../../shared/types'
import { effectiveTransition, findAsset, fmtTime, sceneStarts, totalDuration } from '../../shared/model'
import { useStore } from '../store'
import { cameraAt, engine, usePlay } from '../playback'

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
        {!asset && <div className="w-full h-full grid place-items-center bg-gradient-to-br from-[#14151d] to-[#0b0b10] text-zinc-600 text-xs">нет медиа</div>}
      </div>
    </div>
  )
}

export function Stage({ project }: { project: Project }) {
  const time = usePlay((s) => s.time)
  const scenes = project.scenes
  const starts = sceneStarts(scenes)
  const total = totalDuration(scenes)
  let i = scenes.findIndex((_, k) => time >= starts[k] && time < starts[k] + scenes[k].duration)
  if (i < 0) i = scenes.length ? (time >= total ? scenes.length - 1 : 0) : -1
  const scene = scenes[i]
  const vertical = project.format === '9:16'

  useEffect(() => {
    if (scene) {
      engine.videoSceneStart = starts[i]
      engine.sync(true)
    }
  }, [scene?.id, scene?.mediaAssetId])

  if (!scene) return <div className="grid place-items-center h-full text-zinc-600">Нет сцен</div>
  const local = time - starts[i]
  const tr = effectiveTransition(scenes, i)
  const fading = tr > 0 && local < tr
  const prev = fading ? scenes[i - 1] : null
  const prevProgress = prev ? (prev.duration + local) / (prev.duration + tr) : 0
  const durWithTail = scene.duration + (i + 1 < scenes.length ? effectiveTransition(scenes, i + 1) : 0)
  return (
    <div className="relative bg-black overflow-hidden shadow-lg" data-testid="stage"
      style={{ aspectRatio: vertical ? '9/16' : '16/9', height: vertical ? '100%' : undefined, width: vertical ? undefined : '100%', maxHeight: '100%', maxWidth: '100%' }}>
      {prev && <SceneLayer project={project} scene={prev} progress={prevProgress} opacity={1} live={false} />}
      <SceneLayer project={project} scene={scene} progress={local / durWithTail} opacity={fading ? local / tr : 1} live />
      {fading && <div className="absolute top-1 right-1 text-[10px] bg-black/60 px-1 rounded text-zinc-300">переход: предпросмотр = плавное наложение</div>}
    </div>
  )
}

export function Preview() {
  const project = useStore((s) => s.project)
  const { time, playing, toggle, seek } = usePlay()
  if (!project) return null
  const total = totalDuration(project.scenes)
  return (
    <div className="border-b border-line bg-bg-1">
      <div className="h-[230px] p-2 grid place-items-center"><Stage project={project} /></div>
      <div className="flex items-center gap-2 px-3 pb-2">
        <button data-testid="play" className="btn btn-sm w-9 justify-center" onClick={toggle} disabled={total === 0} title="Пробел">{playing ? '❚❚' : '▶'}</button>
        <input type="range" className="flex-1 accent-[#7c5cff]" min={0} max={Math.max(0.1, total)} step={0.05} value={time} onChange={(e) => seek(parseFloat(e.target.value))} />
        <span className="tabular-nums text-xs text-zinc-400 w-[88px] text-right" data-testid="timecode">{fmtTime(time)} / {fmtTime(total)}</span>
      </div>
    </div>
  )
}
