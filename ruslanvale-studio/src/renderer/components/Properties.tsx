import React, { useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Lock, MousePointerClick, RotateCcw, SlidersHorizontal, Trash2, ZoomIn, ZoomOut, Repeat, Music2, Waves } from 'lucide-react'
import type { CameraPreset } from '../../shared/types'
import { TRANSITIONS } from '../../shared/types'
import { cameraFromPreset, findAsset, sceneStarts } from '../../shared/model'
import { useStore } from '../store'
import { NumField, Slider, Tabs, EmptyState } from './ui'
import { fmtTC } from './Preview'

const PRESETS: { id: CameraPreset; label: string; icon: React.ReactNode }[] = [
  { id: 'static', label: 'Статично', icon: <Lock /> }, { id: 'zoom-in', label: 'Zoom in', icon: <ZoomIn /> }, { id: 'zoom-out', label: 'Zoom out', icon: <ZoomOut /> },
  { id: 'pan-left', label: 'Влево', icon: <ArrowLeft /> }, { id: 'pan-right', label: 'Вправо', icon: <ArrowRight /> }, { id: 'pan-up', label: 'Вверх', icon: <ArrowUp /> },
  { id: 'pan-down', label: 'Вниз', icon: <ArrowDown /> }, { id: 'custom', label: 'Своя', icon: <SlidersHorizontal /> }
]
const pct = (v: number) => Math.round(v * 100) + '%'

function Head({ kicker, title, right }: { kicker: string; title: string; right?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 px-4 pt-3 pb-3 border-b border-border">
      <div className="min-w-0 flex-1"><div className="section-title">{kicker}</div><div className="text-md font-semibold truncate mt-0.5">{title}</div></div>
      {right}
    </div>
  )
}

function ClipProps() {
  const { project, clipId, updateClip, removeClip } = useStore()
  const clip = project!.audioClips.find((c) => c.id === clipId)!
  const a = findAsset(project!, clip.assetId)
  const anchorIdx = project!.scenes.findIndex((s) => s.id === clip.anchorSceneId)
  const set = (p: Partial<typeof clip>) => updateClip(clip.id, p)
  return (
    <div className="h-full overflow-auto" data-testid="props-clip">
      <Head kicker={clip.kind === 'music' ? 'Музыка' : 'Звуковой эффект'} title={a?.name ?? 'Файл отсутствует'}
        right={<button className="btn btn-ghost btn-icon btn-sm text-danger" data-tip="Удалить клип (Del)" aria-label="Удалить клип" onClick={() => removeClip(clip.id)}><Trash2 /></button>} />
      <div className="p-4 space-y-5">
        <div className="card p-4 bg-sunken">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-7 h-7 rounded-md grid place-items-center [&>svg]:w-4 [&>svg]:h-4" style={{ background: `rgb(var(--track-${clip.kind}) / 0.2)`, color: `rgb(var(--track-${clip.kind}))` }}>{clip.kind === 'music' ? <Music2 /> : <Waves />}</span>
            <span className="text-sm font-semibold">Громкость</span><span className="ml-auto text-lg font-semibold tabular">{pct(clip.volume)}</span>
          </div>
          <Slider testId="clip-volume" value={clip.volume} min={0} max={2} step={0.01} onChange={(v) => set({ volume: v })} />
          <div className="flex justify-between text-2xs text-fg-subtle mt-1"><span>0%</span><span>100%</span><span>200%</span></div>
        </div>
        <div>
          <div className="section-title mb-2">Плавность</div>
          <div className="grid grid-cols-2 gap-3">
            <Slider label="Fade in" value={clip.fadeIn} min={0} max={Math.min(10, clip.duration)} step={0.1} fmt={(v) => v.toFixed(1) + ' с'} onChange={(v) => set({ fadeIn: v })} />
            <Slider label="Fade out" value={clip.fadeOut} min={0} max={Math.min(10, clip.duration)} step={0.1} fmt={(v) => v.toFixed(1) + ' с'} onChange={(v) => set({ fadeOut: v })} />
          </div>
        </div>
        <div>
          <div className="section-title mb-2">Положение</div>
          <div className="grid grid-cols-2 gap-3">
            <NumField label={anchorIdx >= 0 ? `От начала сцены ${anchorIdx + 1}` : 'Старт'} unit="с" value={clip.start} min={anchorIdx >= 0 ? -60 : 0} onChange={(v) => set({ start: v })} />
            <NumField label="Длительность" unit="с" value={clip.duration} min={0.1} onChange={(v) => set({ duration: v })} />
            <NumField label="Обрезка начала файла" unit="с" value={clip.trimStart} min={0} max={Math.max(0, (a?.duration ?? 0) - 0.1)} onChange={(v) => set({ trimStart: v })} />
            <div><span className="label">Длина файла</span><div className="h-8 flex items-center text-fg-muted tabular">{a ? a.duration.toFixed(1) + ' с' : '—'}</div></div>
          </div>
          {clip.kind === 'sfx' && <p className="hint mt-2">Эффект привязан к сцене и перемещается вместе с ней при смене порядка.</p>}
        </div>
        <label className="flex items-center gap-2.5 card p-3 cursor-pointer hover:border-border-strong">
          <input type="checkbox" checked={clip.loop} onChange={(e) => set({ loop: e.target.checked })} />
          <Repeat className="w-4 h-4 text-fg-muted" /><span className="flex-1">Зациклить на всю длину клипа</span>
        </label>
      </div>
    </div>
  )
}

type Tab = 'frame' | 'camera' | 'color' | 'audio'

function SceneProps() {
  const { project, sceneId, updateScene } = useStore()
  const [tab, setTab] = useState<Tab>('frame')
  const p = project!
  const scene = p.scenes.find((s) => s.id === sceneId)!
  const i = p.scenes.findIndex((s) => s.id === scene.id)
  const cam = scene.camera
  const setCam = (patch: Partial<typeof cam>) => updateScene(scene.id, { camera: { ...cam, preset: 'custom', ...patch } })
  const asset = findAsset(p, scene.mediaAssetId)
  const voice = findAsset(p, scene.voiceAssetId)
  const starts = sceneStarts(p.scenes)
  return (
    <div className="h-full flex flex-col" data-testid="props-scene">
      <Head kicker={`Сцена ${i + 1} из ${p.scenes.length}`} title={scene.title || 'Без названия'} />
      <div className="px-4 pt-3"><Tabs value={tab} onChange={setTab} items={[{ id: 'frame', label: 'Кадр' }, { id: 'camera', label: 'Камера' }, { id: 'color', label: 'Цвет' }, { id: 'audio', label: 'Звук' }]} /></div>
      <div className="flex-1 overflow-auto p-4 space-y-4">
        {tab === 'frame' && <>
          <label className="block"><span className="label">Название</span><input className="input" value={scene.title} onChange={(e) => updateScene(scene.id, { title: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3">
            <NumField testId="prop-duration" label="Длительность" unit="с" value={scene.duration} min={0.5} max={600} onChange={(v) => updateScene(scene.id, { duration: v })} />
            <div><span className="label">Начало на шкале</span><div className="h-8 flex items-center font-mono text-fg-muted">{fmtTC(starts[i])}</div></div>
          </div>
          <div className="card p-3 flex items-center gap-3 bg-sunken">
            <div className="flex-1 min-w-0"><div className="label mb-0.5">Медиа</div><div className="truncate">{asset ? asset.name : <span className="text-warning">Не привязано</span>}</div></div>
            {asset && <span className="badge badge-neutral">{asset.kind === 'video' ? 'видео' : 'фото'}</span>}
            <button className="btn btn-sm" onClick={() => useStore.getState().setModule('visual')}>{asset ? 'Заменить' : 'Выбрать'}</button>
          </div>
          <div>
            <span className="label">Переход в эту сцену</span>
            <select data-testid="prop-transition" className="select" value={scene.transition.type} disabled={i === 0}
              onChange={(e) => updateScene(scene.id, { transition: { ...scene.transition, type: e.target.value as any } })}>
              {TRANSITIONS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
            {i === 0 ? <p className="hint mt-1.5">Первая сцена начинается без перехода.</p> : scene.transition.type !== 'none' &&
              <div className="mt-3"><Slider label="Длительность перехода" value={scene.transition.duration} min={0.1} max={2} step={0.1} fmt={(v) => v.toFixed(1) + ' с'} onChange={(v) => updateScene(scene.id, { transition: { ...scene.transition, duration: v } })} /></div>}
          </div>
        </>}
        {tab === 'camera' && <>
          <div className="grid grid-cols-4 gap-1.5">
            {PRESETS.map((pr) => (
              <button key={pr.id} data-tip={pr.label} onClick={() => updateScene(scene.id, { camera: pr.id === 'custom' ? { ...cam, preset: 'custom' } : cameraFromPreset(pr.id) })}
                className={`flex flex-col items-center gap-1 py-2 rounded-md border text-2xs transition-colors [&>svg]:w-4 [&>svg]:h-4 ${cam.preset === pr.id ? 'btn-active' : 'border-border bg-elevated text-fg-muted hover:text-fg hover:border-border-strong'}`}>
                {pr.icon}{pr.label}
              </button>
            ))}
          </div>
          <div>
            <div className="section-title mb-2">Масштаб</div>
            <div className="grid grid-cols-2 gap-3">
              <NumField label="В начале" value={cam.zoomStart} min={1} max={3} step={0.05} unit="×" onChange={(v) => setCam({ zoomStart: v })} />
              <NumField label="В конце" value={cam.zoomEnd} min={1} max={3} step={0.05} unit="×" onChange={(v) => setCam({ zoomEnd: v })} />
            </div>
          </div>
          <div>
            <div className="section-title mb-2">Точка фокуса (0 — край, 0.5 — центр)</div>
            <div className="grid grid-cols-2 gap-3">
              <NumField label="X в начале" value={cam.fxStart} min={0} max={1} step={0.05} onChange={(v) => setCam({ fxStart: v })} />
              <NumField label="X в конце" value={cam.fxEnd} min={0} max={1} step={0.05} onChange={(v) => setCam({ fxEnd: v })} />
              <NumField label="Y в начале" value={cam.fyStart} min={0} max={1} step={0.05} onChange={(v) => setCam({ fyStart: v })} />
              <NumField label="Y в конце" value={cam.fyEnd} min={0} max={1} step={0.05} onChange={(v) => setCam({ fyEnd: v })} />
            </div>
            <p className="hint mt-2">Для панорамы нужен масштаб больше 1× — тогда кадру есть куда смещаться.</p>
          </div>
        </>}
        {tab === 'color' && <>
          <Slider label="Яркость" value={scene.color.brightness} min={-0.5} max={0.5} fmt={(v) => (v > 0 ? '+' : '') + Math.round(v * 100)} onChange={(v) => updateScene(scene.id, { color: { ...scene.color, brightness: v } })} />
          <Slider label="Контраст" value={scene.color.contrast} min={0.5} max={2} fmt={pct} onChange={(v) => updateScene(scene.id, { color: { ...scene.color, contrast: v } })} />
          <Slider label="Насыщенность" value={scene.color.saturation} min={0} max={2} fmt={pct} onChange={(v) => updateScene(scene.id, { color: { ...scene.color, saturation: v } })} />
          <button className="btn btn-sm" onClick={() => updateScene(scene.id, { color: { brightness: 0, contrast: 1, saturation: 1 } })}><RotateCcw />Сбросить цвет</button>
          <p className="hint">Двойной клик по ползунку — сброс значения.</p>
        </>}
        {tab === 'audio' && <>
          <div className="card p-3 bg-sunken flex items-center gap-3">
            <div className="flex-1 min-w-0"><div className="label mb-0.5">Озвучка</div><div className="truncate">{voice ? voice.name : <span className="text-fg-subtle">Не привязана</span>}</div></div>
            <button className="btn btn-sm" onClick={() => useStore.getState().setModule('voice')}>{voice ? 'Заменить' : 'Выбрать'}</button>
          </div>
          {voice && voice.duration > scene.duration + 0.05 && <div className="text-sm text-warning">Озвучка ({voice.duration.toFixed(1)} с) длиннее сцены и будет обрезана.
            <button className="btn btn-sm mt-2" onClick={() => updateScene(scene.id, { duration: Math.round(voice.duration * 10) / 10 + 0.2 })}>Подогнать длительность сцены</button></div>}
          <Slider label="Громкость озвучки" value={scene.voiceVolume} min={0} max={2} fmt={pct} onChange={(v) => updateScene(scene.id, { voiceVolume: v })} />
        </>}
      </div>
    </div>
  )
}

export function Properties() {
  const { project, sceneId, clipId } = useStore()
  if (!project) return null
  if (clipId && project.audioClips.some((c) => c.id === clipId)) return <ClipProps />
  if (sceneId && project.scenes.some((s) => s.id === sceneId)) return <SceneProps />
  return <EmptyState icon={<MousePointerClick />} title="Ничего не выбрано" text="Выберите сцену или аудиоклип на шкале — здесь появятся его свойства." />
}
