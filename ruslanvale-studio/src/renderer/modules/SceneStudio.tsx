import React, { useRef, useState } from 'react'
import { ArrowDown, ArrowUp, CheckCircle2, Clapperboard, Copy, Film, Image, ImageOff, Mic, MicOff, Plus, Trash2, GripVertical } from 'lucide-react'
import type { Project, Scene } from '../../shared/types'
import { findAsset, sceneStarts } from '../../shared/model'
import { useStore } from '../store'
import { confirmDialog, openMenu, useElementWidth } from '../ui-store'
import { NumField, EmptyState } from '../components/ui'
import { ModuleHeader } from '../components/Workspace'
import { fmtTC } from '../components/Preview'
import { usePlay } from '../playback'

export function readiness(p: Project, s: Scene): { level: 'success' | 'warning' | 'neutral'; label: string } {
  const media = !!findAsset(p, s.mediaAssetId)
  const voice = !!findAsset(p, s.voiceAssetId)
  if (!media) return { level: 'warning', label: 'Нет медиа' }
  if (!voice) return { level: 'neutral', label: 'Без озвучки' }
  return { level: 'success', label: 'Готова' }
}

function Thumb({ p, s, className }: { p: Project; s: Scene; className: string }) {
  const a = findAsset(p, s.mediaAssetId)
  return (
    <div className={`relative shrink-0 rounded-md overflow-hidden bg-sunken border border-border grid place-items-center text-fg-subtle ${className}`}>
      {a?.kind === 'image' ? <img src={window.studio.media.url(p.id, a.file)} className="w-full h-full object-cover" draggable={false} alt="" />
        : a?.kind === 'video' ? <video src={window.studio.media.url(p.id, a.file)} className="w-full h-full object-cover" muted preload="metadata" />
          : <ImageOff className="w-5 h-5" />}
      {a?.kind === 'video' && <span className="absolute bottom-1 right-1 badge badge-neutral bg-black/70 border-transparent"><Film />видео</span>}
    </div>
  )
}

export function SceneStudio() {
  const { project, sceneId, selectScene, addScene, removeScene, duplicateScene, moveScene, updateScene, setModule } = useStore()
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [overIdx, setOverIdx] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const cw = useElementWidth(root)
  if (!project) return null
  const listW = cw < 860 ? 290 : Math.min(440, Math.round(cw * 0.45))
  const narrowDetail = cw - listW < 520
  const scenes = project.scenes
  const starts = sceneStarts(scenes)
  const i = scenes.findIndex((s) => s.id === sceneId)
  const scene = scenes[i]
  const ready = scenes.filter((s) => readiness(project, s).level === 'success').length
  const del = async (s: Scene, k: number) => {
    if (await confirmDialog({ title: `Удалить сцену ${k + 1}?`, message: `«${s.title}» и привязанные к ней эффекты будут удалены.`, confirmLabel: 'Удалить', danger: true })) removeScene(s.id)
  }
  const select = (s: Scene, k: number) => { selectScene(s.id); usePlay.getState().seek(starts[k]) }

  return (
    <div ref={root} className="h-full flex flex-col">
      <ModuleHeader title="Scene Studio" subtitle={scenes.length ? `${scenes.length} сцен · готово ${ready} из ${scenes.length}` : 'Структура видео по сценам'}>
        <button data-testid="add-scene" className="btn btn-primary" onClick={() => addScene({}, i >= 0 ? i + 1 : undefined)}><Plus />Добавить сцену</button>
      </ModuleHeader>
      {scenes.length === 0 ? (
        <EmptyState icon={<Clapperboard />} title="Сцен пока нет" text="Разбейте сценарий на сцены в Script Studio или добавьте первую сцену вручную."
          action={<div className="flex gap-2"><button className="btn" onClick={() => setModule('script')}>Открыть Script Studio</button><button className="btn btn-primary" onClick={() => addScene()}><Plus />Добавить сцену</button></div>} />
      ) : (
        <div className="flex-1 min-h-0 flex">
          {/* list */}
          <div style={{ width: listW }} className="shrink-0 border-r border-border overflow-auto p-3 space-y-1.5" role="listbox" aria-label="Сцены">
            {scenes.map((s, k) => {
              const r = readiness(project, s)
              const a = findAsset(project, s.mediaAssetId)
              return (
                <div key={s.id} role="option" aria-selected={s.id === sceneId} tabIndex={0} data-testid="scene-card"
                  draggable onDragStart={() => setDragIdx(k)} onDragEnd={() => { setDragIdx(null); setOverIdx(null) }}
                  onDragOver={(e) => { if (dragIdx !== null) { e.preventDefault(); setOverIdx(k) } }}
                  onDrop={() => { if (dragIdx !== null) moveScene(dragIdx, k); setDragIdx(null); setOverIdx(null) }}
                  onClick={() => select(s, k)} onKeyDown={(e) => e.key === 'Enter' && select(s, k)}
                  onContextMenu={(e) => { selectScene(s.id); openMenu(e, [
                    { label: 'Выше', icon: <ArrowUp />, disabled: k === 0, onClick: () => moveScene(k, k - 1) },
                    { label: 'Ниже', icon: <ArrowDown />, disabled: k === scenes.length - 1, onClick: () => moveScene(k, k + 1) },
                    { label: 'Дублировать', icon: <Copy />, shortcut: '⌘D', onClick: () => duplicateScene(s.id) },
                    { label: 'Удалить…', icon: <Trash2 />, danger: true, onClick: () => del(s, k) }]) }}
                  className={`group relative flex gap-3 p-2 pr-3 rounded-lg border cursor-pointer transition-colors
                    ${s.id === sceneId ? 'selected' : 'border-transparent hover:bg-surface hover:border-border'} ${dragIdx === k ? 'opacity-40' : ''}`}>
                  {overIdx === k && dragIdx !== null && dragIdx !== k && <div className={`absolute left-2 right-2 h-0.5 bg-primary-soft rounded ${dragIdx < k ? '-bottom-1' : '-top-1'}`} />}
                  <GripVertical className="w-3.5 h-3.5 text-fg-subtle self-center -mx-1 opacity-0 group-hover:opacity-100 cursor-grab" />
                  <Thumb p={project} s={s} className={cw < 860 ? 'w-[72px] h-[44px]' : 'w-[96px] h-[54px]'} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-primary-soft tabular">{String(k + 1).padStart(2, '0')}</span>
                      <span data-testid="scene-card-title" className="font-semibold truncate flex-1">{s.title || 'Без названия'}</span>
                      <span className="text-xs text-fg-muted tabular">{s.duration.toFixed(1)}с</span>
                    </div>
                    <p className="text-xs text-fg-muted line-clamp-2 mt-0.5 leading-snug">{s.narration || <span className="text-fg-subtle italic">Нет текста озвучки</span>}</p>
                    <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                      <span className={`badge badge-${r.level}`}>{r.level === 'success' && <CheckCircle2 />}{r.label}</span>
                      {a && <span className="badge badge-neutral">{a.kind === 'video' ? <Film /> : <Image />}{a.kind === 'video' ? 'видео' : 'фото'}</span>}
                      {findAsset(project, s.voiceAssetId) && <span className="badge badge-neutral"><Mic />голос</span>}
                    </div>
                  </div>
                  <div className="absolute right-2 top-2 hidden group-hover:flex gap-0.5 bg-elevated rounded-md shadow-2 border border-border">
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Выше" data-tip="Выше" disabled={k === 0} onClick={(e) => { e.stopPropagation(); moveScene(k, k - 1) }}><ArrowUp /></button>
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Ниже" data-tip="Ниже" disabled={k === scenes.length - 1} onClick={(e) => { e.stopPropagation(); moveScene(k, k + 1) }}><ArrowDown /></button>
                  </div>
                </div>
              )
            })}
            <button className="w-full h-10 rounded-lg border border-dashed border-border text-fg-muted hover:text-fg hover:border-primary/60 hover:bg-primary/5 flex items-center justify-center gap-2 text-sm" onClick={() => addScene()}><Plus className="w-4 h-4" />Сцена в конец</button>
          </div>
          {/* detail */}
          <div className="flex-1 min-w-0 overflow-auto">
            {!scene ? <EmptyState icon={<Clapperboard />} title="Выберите сцену" text="Нажмите на карточку слева, чтобы отредактировать её текст и описание." /> : (
              <div className={`max-w-[760px] space-y-5 ${narrowDetail ? 'p-4' : 'p-6'}`} data-testid="scene-detail">
                <div className="flex items-center gap-2">
                  <span className="badge badge-primary whitespace-nowrap">Сцена {i + 1}</span>
                  <span className="text-xs text-fg-subtle font-mono whitespace-nowrap">{fmtTC(starts[i])}{narrowDetail ? '' : ` — ${fmtTC(starts[i] + scene.duration)}`}</span>
                  <div className="ml-auto flex gap-1">
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Переместить выше" data-tip="Выше" disabled={i === 0} onClick={() => moveScene(i, i - 1)}><ArrowUp /></button>
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Переместить ниже" data-tip="Ниже" disabled={i === scenes.length - 1} onClick={() => moveScene(i, i + 1)}><ArrowDown /></button>
                    <button className="btn btn-ghost btn-icon btn-sm" aria-label="Дублировать" data-tip="Дублировать (⌘D)" onClick={() => duplicateScene(scene.id)}><Copy /></button>
                    <button data-testid="delete-scene" className="btn btn-ghost btn-icon btn-sm text-danger" aria-label="Удалить сцену" data-tip="Удалить сцену" onClick={() => del(scene, i)}><Trash2 /></button>
                  </div>
                </div>
                <div className={`flex gap-4 ${narrowDetail ? 'flex-col' : ''}`}>
                  <Thumb p={project} s={scene} className={project.format === '9:16' ? 'w-[108px] h-[192px]' : narrowDetail ? 'w-full aspect-video h-auto' : 'w-[224px] h-[126px]'} />
                  <div className="flex-1 min-w-0 space-y-3">
                    <label className="block"><span className="label">Название</span>
                      <input data-testid="scene-title" className="input h-10 text-md font-semibold" value={scene.title} onChange={(e) => updateScene(scene.id, { title: e.target.value })} /></label>
                    <div className="flex gap-2 items-end flex-wrap">
                      <NumField className="w-32" label="Длительность" unit="с" value={scene.duration} min={0.5} max={600} onChange={(v) => updateScene(scene.id, { duration: v })} />
                      <button className="btn" onClick={() => setModule('visual')}>{findAsset(project, scene.mediaAssetId) ? <Image /> : <ImageOff />}Медиа…</button>
                      <button className="btn" onClick={() => setModule('voice')}>{findAsset(project, scene.voiceAssetId) ? <Mic /> : <MicOff />}Озвучка…</button>
                    </div>
                  </div>
                </div>
                <label className="block"><span className="label">Текст озвучки</span>
                  <textarea data-testid="scene-narration" className="textarea min-h-[120px] text-md" placeholder="Что говорит диктор в этой сцене" value={scene.narration} onChange={(e) => updateScene(scene.id, { narration: e.target.value })} /></label>
                <label className="block"><span className="label">Описание визуала</span>
                  <textarea className="textarea min-h-[96px]" placeholder="Что в кадре: объект, свет, ракурс, настроение…" value={scene.visualPrompt} onChange={(e) => updateScene(scene.id, { visualPrompt: e.target.value })} />
                  <span className="hint mt-1 block">Пригодится для будущей AI-генерации изображений и видео.</span></label>
                <p className="hint">Переход, камера и цвет — на панели свойств справа.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
