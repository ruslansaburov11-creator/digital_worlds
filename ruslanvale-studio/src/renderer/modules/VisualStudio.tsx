import React from 'react'
import { cameraFromPreset } from '../../shared/model'
import type { CameraPreset, MediaAsset } from '../../shared/types'
import { useStore } from '../store'
import { DropZone, pickAndAdd } from '../lib'
import { Empty } from '../components/ui'

const QUICK: { id: CameraPreset; label: string }[] = [
  { id: 'static', label: 'Статично' }, { id: 'zoom-in', label: 'Zoom in' }, { id: 'zoom-out', label: 'Zoom out' },
  { id: 'pan-left', label: '← Пан' }, { id: 'pan-right', label: 'Пан →' }
]

export function VisualStudio() {
  const { project, sceneId, selectScene, updateScene, edit, say } = useStore()
  if (!project) return null
  const scene = project.scenes.find((s) => s.id === sceneId)
  const lib = project.assets.filter((a) => a.kind !== 'audio')
  const attach = (a: MediaAsset) => {
    if (!scene) return say('Сначала выберите сцену (полоса сверху).', 'error')
    updateScene(scene.id, { mediaAssetId: a.id, mediaSource: 'local', mediaType: a.kind === 'video' ? 'video' : 'image' })
  }
  const autoAttach = () => {
    const free = project.scenes.filter((s) => !s.mediaAssetId)
    const unused = lib.filter((a) => !project.scenes.some((s) => s.mediaAssetId === a.id))
    const n = Math.min(free.length, unused.length)
    if (n === 0) return say('Нет свободных сцен или неиспользованных файлов.', 'error')
    edit((p) => {
      for (let k = 0; k < n; k++) {
        const s = p.scenes.find((x) => x.id === free[k].id)!
        s.mediaAssetId = unused[k].id; s.mediaSource = 'local'; s.mediaType = unused[k].kind === 'video' ? 'video' : 'image'
      }
    })
    say(`Привязано к сценам: ${n}`)
  }
  return (
    <DropZone kinds={['image', 'video']} className="h-full flex flex-col">
      <div className="flex items-center gap-2 p-4 pb-2 flex-wrap">
        <h2 className="text-lg font-semibold mr-2">Visual Studio</h2>
        <button data-testid="import-images" className="btn" onClick={() => pickAndAdd('image')}>🖼 Импорт изображений</button>
        <button data-testid="import-videos" className="btn" onClick={() => pickAndAdd('video')}>🎞 Импорт видео</button>
        <button className="btn" onClick={autoAttach} title="Файлы из библиотеки по порядку → сцены без медиа">Привязать по порядку</button>
        <span className="text-xs text-zinc-500 ml-auto">Можно перетащить файлы сюда</span>
      </div>
      {/* scene strip */}
      <div className="px-4 pb-2 flex gap-2 overflow-x-auto">
        {project.scenes.length === 0 && <span className="text-zinc-500 text-xs">Нет сцен — создайте их в Script/Scene Studio.</span>}
        {project.scenes.map((s, i) => {
          const a = project.assets.find((x) => x.id === s.mediaAssetId)
          return (
            <button key={s.id} data-testid="visual-scene" onClick={() => selectScene(s.id)}
              className={`shrink-0 w-28 text-left rounded border p-1 bg-bg-2 ${s.id === sceneId ? 'border-accent' : 'border-line'}`}>
              <div className="h-14 bg-bg-1 rounded overflow-hidden grid place-items-center text-[10px] text-zinc-600">
                {a?.kind === 'image' ? <img src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" draggable={false} />
                  : a?.kind === 'video' ? <video src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" muted preload="metadata" /> : 'пусто'}
              </div>
              <div className="text-[11px] truncate mt-1">{i + 1}. {s.title}</div>
            </button>
          )
        })}
      </div>
      {scene && (
        <div className="mx-4 mb-2 card p-2 flex items-center gap-3 flex-wrap text-xs">
          <span className="text-zinc-400">Сцена «{scene.title}»:</span>
          <span className="text-zinc-300">{project.assets.find((a) => a.id === scene.mediaAssetId)?.name ?? 'медиа не привязано'}</span>
          {scene.mediaAssetId && <button className="btn btn-sm" onClick={() => updateScene(scene.id, { mediaAssetId: undefined, mediaSource: 'none' })}>Отвязать</button>}
          {scene.mediaType === 'video' && scene.mediaAssetId && (
            <button className="btn btn-sm" onClick={() => updateScene(scene.id, { duration: Math.max(0.5, project.assets.find((a) => a.id === scene.mediaAssetId)?.duration ?? scene.duration) })}>Длительность сцены = длине видео</button>
          )}
          <span className="ml-auto text-zinc-500">Камера:</span>
          {QUICK.map((q) => <button key={q.id} className={`btn btn-sm ${scene.camera.preset === q.id ? 'border-accent' : ''}`} onClick={() => updateScene(scene.id, { camera: cameraFromPreset(q.id) })}>{q.label}</button>)}
          <span className="text-zinc-600" title="Генерация изображений/видео через Higgsfield, Google AI и др. будет добавлена в следующих этапах">Источник: локальный файл (AI-генерация — скоро)</span>
        </div>
      )}
      <div className="flex-1 overflow-auto px-4 pb-4">
        {lib.length === 0 ? <Empty>Библиотека пуста.<br />Импортируйте изображения/видео или перетащите файлы в это окно.<br />Затем выберите сцену и нажмите на файл, чтобы привязать его.</Empty> : (
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))' }}>
            {lib.map((a) => {
              const used = project.scenes.filter((s) => s.mediaAssetId === a.id).length
              return (
                <button key={a.id} data-testid="asset" onClick={() => attach(a)} className="card overflow-hidden text-left hover:border-accent">
                  <div className="h-24 bg-black">
                    {a.kind === 'image' ? <img src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" draggable={false} />
                      : <video src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" muted preload="metadata" />}
                  </div>
                  <div className="p-2"><div className="truncate text-xs">{a.name}</div>
                    <div className="text-[10px] text-zinc-500">{a.kind === 'video' ? `видео · ${a.duration.toFixed(1)} с` : 'изображение'} · {a.width}×{a.height}{used ? ` · в сценах: ${used}` : ''}</div></div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </DropZone>
  )
}
