import React from 'react'
import type { CameraPreset } from '../../shared/types'
import { TRANSITIONS } from '../../shared/types'
import { cameraFromPreset, findAsset, sceneStarts } from '../../shared/model'
import { useStore } from '../store'
import { NumField, Section, Slider, Empty } from './ui'

const PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'static', label: 'Статично' }, { id: 'zoom-in', label: 'Медленный zoom in' }, { id: 'zoom-out', label: 'Zoom out' },
  { id: 'pan-left', label: 'Панорама ←' }, { id: 'pan-right', label: 'Панорама →' }, { id: 'pan-up', label: 'Панорама ↑' }, { id: 'pan-down', label: 'Панорама ↓' }, { id: 'custom', label: 'Своя' }
]

export function Properties() {
  const { project, sceneId, clipId, updateScene, updateClip, removeClip } = useStore()
  if (!project) return null
  const clip = project.audioClips.find((c) => c.id === clipId)
  const scene = project.scenes.find((s) => s.id === sceneId)

  if (clip) {
    const a = findAsset(project, clip.assetId)
    const anchorIdx = project.scenes.findIndex((s) => s.id === clip.anchorSceneId)
    return (
      <div className="overflow-auto h-full" data-testid="props-clip">
        <Section title={clip.kind === 'music' ? 'Свойства: музыка' : 'Свойства: звуковой эффект'}>
          <div className="text-zinc-300 mb-2 truncate">{a?.name}</div>
          <Slider label="Громкость" value={clip.volume} min={0} max={2} onChange={(v) => updateClip(clip.id, { volume: v })} fmt={(v) => Math.round(v * 100) + '%'} />
          <div className="grid grid-cols-2 gap-2 mb-2">
            <div><span className="label">Fade in, с</span><NumField value={clip.fadeIn} min={0} max={clip.duration} onChange={(v) => updateClip(clip.id, { fadeIn: v })} /></div>
            <div><span className="label">Fade out, с</span><NumField value={clip.fadeOut} min={0} max={clip.duration} onChange={(v) => updateClip(clip.id, { fadeOut: v })} /></div>
            <div><span className="label">{anchorIdx >= 0 ? `Смещение от сцены ${anchorIdx + 1}, с` : 'Старт, с'}</span><NumField value={clip.start} min={anchorIdx >= 0 ? -60 : 0} onChange={(v) => updateClip(clip.id, { start: v })} /></div>
            <div><span className="label">Длительность, с</span><NumField value={clip.duration} min={0.1} onChange={(v) => updateClip(clip.id, { duration: v })} /></div>
            <div><span className="label">Обрезка начала, с</span><NumField value={clip.trimStart} min={0} max={Math.max(0, (a?.duration ?? 0) - 0.1)} onChange={(v) => updateClip(clip.id, { trimStart: v })} /></div>
          </div>
          <label className="flex items-center gap-2 mb-3"><input type="checkbox" checked={clip.loop} onChange={(e) => updateClip(clip.id, { loop: e.target.checked })} /> Зациклить, пока длится клип</label>
          <button className="btn btn-danger btn-sm" onClick={() => removeClip(clip.id)}>Удалить клип с шкалы</button>
        </Section>
      </div>
    )
  }

  if (!scene) return <Empty>Выберите сцену или аудиоклип на шкале, чтобы изменить свойства.</Empty>
  const i = project.scenes.findIndex((s) => s.id === scene.id)
  const cam = scene.camera
  const setCam = (patch: Partial<typeof cam>) => updateScene(scene.id, { camera: { ...cam, preset: 'custom', ...patch } })
  const asset = findAsset(project, scene.mediaAssetId)
  const starts = sceneStarts(project.scenes)
  return (
    <div className="overflow-auto h-full" data-testid="props-scene">
      <Section title={`Сцена ${i + 1}`}>
        <span className="label">Название</span>
        <input className="field mb-2" value={scene.title} onChange={(e) => updateScene(scene.id, { title: e.target.value })} />
        <div className="grid grid-cols-2 gap-2">
          <div><span className="label">Длительность, с</span><NumField testId="prop-duration" value={scene.duration} min={0.5} max={600} onChange={(v) => updateScene(scene.id, { duration: v })} /></div>
          <div><span className="label">Старт на шкале</span><div className="py-1.5 text-zinc-400 tabular-nums">{starts[i].toFixed(1)} с</div></div>
        </div>
        <div className="text-xs text-zinc-500 mt-2">Медиа: {asset ? `${asset.name} (${asset.kind === 'video' ? 'видео' : 'изображение'})` : 'не привязано'}</div>
      </Section>
      <Section title="Переход в эту сцену">
        <select className="field mb-2" value={scene.transition.type} disabled={i === 0}
          onChange={(e) => updateScene(scene.id, { transition: { ...scene.transition, type: e.target.value as any } })}>
          {TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        {i === 0 ? <div className="text-xs text-zinc-500">У первой сцены нет входного перехода.</div> :
          <Slider label="Длительность перехода, с" value={scene.transition.duration} min={0.1} max={2} step={0.1} onChange={(v) => updateScene(scene.id, { transition: { ...scene.transition, duration: v } })} />}
      </Section>
      <Section title="Движение камеры">
        <select className="field mb-2" value={cam.preset} onChange={(e) => updateScene(scene.id, { camera: e.target.value === 'custom' ? { ...cam, preset: 'custom' } : cameraFromPreset(e.target.value as CameraPreset) })}>
          {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <div className="grid grid-cols-2 gap-2">
          <div><span className="label">Масштаб старт</span><NumField value={cam.zoomStart} min={1} max={3} step={0.05} onChange={(v) => setCam({ zoomStart: v })} /></div>
          <div><span className="label">Масштаб конец</span><NumField value={cam.zoomEnd} min={1} max={3} step={0.05} onChange={(v) => setCam({ zoomEnd: v })} /></div>
          <div><span className="label">Фокус X старт</span><NumField value={cam.fxStart} min={0} max={1} step={0.05} onChange={(v) => setCam({ fxStart: v })} /></div>
          <div><span className="label">Фокус X конец</span><NumField value={cam.fxEnd} min={0} max={1} step={0.05} onChange={(v) => setCam({ fxEnd: v })} /></div>
          <div><span className="label">Фокус Y старт</span><NumField value={cam.fyStart} min={0} max={1} step={0.05} onChange={(v) => setCam({ fyStart: v })} /></div>
          <div><span className="label">Фокус Y конец</span><NumField value={cam.fyEnd} min={0} max={1} step={0.05} onChange={(v) => setCam({ fyEnd: v })} /></div>
        </div>
        <div className="text-[11px] text-zinc-500 mt-2">Фокус 0…1: точка кадра, к которой смещается окно при увеличении (0 — край, 0.5 — центр). Масштаб &gt; 1 нужен для панорамы.</div>
      </Section>
      <Section title="Цветокоррекция" right={<button className="btn btn-sm mr-3" onClick={() => updateScene(scene.id, { color: { brightness: 0, contrast: 1, saturation: 1 } })}>Сброс</button>}>
        <Slider label="Яркость" value={scene.color.brightness} min={-0.5} max={0.5} onChange={(v) => updateScene(scene.id, { color: { ...scene.color, brightness: v } })} />
        <Slider label="Контраст" value={scene.color.contrast} min={0.5} max={2} onChange={(v) => updateScene(scene.id, { color: { ...scene.color, contrast: v } })} />
        <Slider label="Насыщенность" value={scene.color.saturation} min={0} max={2} onChange={(v) => updateScene(scene.id, { color: { ...scene.color, saturation: v } })} />
      </Section>
      <Section title="Озвучка сцены">
        <div className="text-xs text-zinc-400 mb-2">{findAsset(project, scene.voiceAssetId)?.name ?? 'не привязана (Voice Studio)'}</div>
        <Slider label="Громкость озвучки" value={scene.voiceVolume} min={0} max={2} onChange={(v) => updateScene(scene.id, { voiceVolume: v })} fmt={(v) => Math.round(v * 100) + '%'} />
      </Section>
    </div>
  )
}
