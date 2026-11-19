import React, { useState } from 'react'
import { findAsset } from '../../shared/model'
import { useStore } from '../store'
import { NumField, Empty } from '../components/ui'

export function SceneStudio() {
  const { project, sceneId, selectScene, addScene, removeScene, duplicateScene, moveScene, updateScene } = useStore()
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  if (!project) return null
  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 p-4 pb-2">
        <h2 className="text-lg font-semibold mr-2">Scene Studio</h2>
        <button data-testid="add-scene" className="btn btn-primary" onClick={() => addScene()}>＋ Добавить сцену</button>
        <span className="text-xs text-zinc-500 ml-auto">Перетаскивайте карточки или используйте ↑ ↓ для смены порядка</span>
      </div>
      <div className="flex-1 overflow-auto p-4 pt-2 space-y-3">
        {project.scenes.length === 0 && <Empty>Сцен пока нет. Разбейте сценарий в Script Studio или добавьте сцену вручную.</Empty>}
        {project.scenes.map((s, i) => {
          const a = findAsset(project, s.mediaAssetId)
          return (
            <div key={s.id} data-testid="scene-card" draggable onDragStart={() => setDragIdx(i)} onDragOver={(e) => e.preventDefault()}
              onDrop={() => { if (dragIdx !== null) moveScene(dragIdx, i); setDragIdx(null) }}
              onClick={() => selectScene(s.id)}
              className={`card p-3 flex gap-3 ${s.id === sceneId ? 'border-accent' : ''}`}>
              <div className="w-8 text-center text-zinc-500 font-semibold pt-1">{i + 1}</div>
              <div className="w-28 h-16 shrink-0 rounded bg-bg-1 border border-line overflow-hidden grid place-items-center text-[10px] text-zinc-600">
                {a?.kind === 'image' ? <img src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" draggable={false} />
                  : a?.kind === 'video' ? <video src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" muted preload="metadata" /> : 'нет медиа'}
              </div>
              <div className="flex-1 min-w-0 grid gap-2">
                <div className="flex gap-2">
                  <input data-testid="scene-title" className="field flex-1" value={s.title} onChange={(e) => updateScene(s.id, { title: e.target.value })} />
                  <NumField className="w-24" value={s.duration} min={0.5} max={600} unit="с" onChange={(v) => updateScene(s.id, { duration: v })} />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><span className="label">Текст озвучки</span><textarea className="field h-16 resize-none" value={s.narration} onChange={(e) => updateScene(s.id, { narration: e.target.value })} /></div>
                  <div><span className="label">Описание визуала</span><textarea className="field h-16 resize-none" placeholder="Что в кадре: объект, свет, ракурс…" value={s.visualPrompt} onChange={(e) => updateScene(s.id, { visualPrompt: e.target.value })} /></div>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <button className="btn btn-sm" disabled={i === 0} title="Выше" onClick={(e) => { e.stopPropagation(); moveScene(i, i - 1) }}>↑</button>
                <button className="btn btn-sm" disabled={i === project.scenes.length - 1} title="Ниже" onClick={(e) => { e.stopPropagation(); moveScene(i, i + 1) }}>↓</button>
                <button className="btn btn-sm" title="Дублировать" onClick={(e) => { e.stopPropagation(); duplicateScene(s.id) }}>⧉</button>
                <button data-testid="delete-scene" className="btn btn-sm btn-danger" title="Удалить" onClick={(e) => { e.stopPropagation(); if (window.confirm(`Удалить сцену ${i + 1}?`)) removeScene(s.id) }}>✕</button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
