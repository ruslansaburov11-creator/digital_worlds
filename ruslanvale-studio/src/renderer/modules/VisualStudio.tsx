import React from 'react'
import { Film, Image, ImageOff, Link2, Link2Off, Sparkles, Timer, Upload, Wand2 } from 'lucide-react'
import { cameraFromPreset } from '../../shared/model'
import type { CameraPreset, MediaAsset } from '../../shared/types'
import { useStore } from '../store'
import { DropZone, pickAndAdd } from '../lib'
import { EmptyState } from '../components/ui'
import { ModuleHeader } from '../components/Workspace'

const QUICK: { id: CameraPreset; label: string }[] = [
  { id: 'static', label: 'Статично' }, { id: 'zoom-in', label: 'Zoom in' }, { id: 'zoom-out', label: 'Zoom out' }, { id: 'pan-left', label: 'Пан ←' }, { id: 'pan-right', label: 'Пан →' }
]

export function VisualStudio() {
  const { project, sceneId, selectScene, updateScene, edit, say } = useStore()
  if (!project) return null
  const scene = project.scenes.find((s) => s.id === sceneId)
  const lib = project.assets.filter((a) => a.kind !== 'audio')
  const attach = (a: MediaAsset) => {
    if (!scene) return say('Сначала выберите сцену в верхней полосе.', 'warning')
    updateScene(scene.id, { mediaAssetId: a.id, mediaSource: 'local', mediaType: a.kind === 'video' ? 'video' : 'image' })
  }
  const autoAttach = () => {
    const free = project.scenes.filter((s) => !s.mediaAssetId)
    const unused = lib.filter((a) => !project.scenes.some((s) => s.mediaAssetId === a.id))
    const n = Math.min(free.length, unused.length)
    if (n === 0) return say('Нет сцен без медиа или неиспользованных файлов.', 'warning')
    edit((p) => {
      for (let k = 0; k < n; k++) {
        const s = p.scenes.find((x) => x.id === free[k].id)!
        s.mediaAssetId = unused[k].id; s.mediaSource = 'local'; s.mediaType = unused[k].kind === 'video' ? 'video' : 'image'
      }
    })
    say(`Привязано к сценам: ${n}`, 'success')
  }
  const cur = project.assets.find((a) => a.id === scene?.mediaAssetId)
  return (
    <DropZone kinds={['image', 'video']} label="Отпустите, чтобы импортировать изображения и видео" className="h-full flex flex-col">
      <ModuleHeader title="Visual Studio" subtitle="Медиатека и привязка изображений и видео к сценам">
        <button className="btn" onClick={autoAttach} data-tip="Неиспользованные файлы по порядку → сцены без медиа"><Wand2 />Привязать по порядку</button>
        <button data-testid="import-images" className="btn" onClick={() => pickAndAdd('image')}><Image />Изображения</button>
        <button data-testid="import-videos" className="btn btn-primary" onClick={() => pickAndAdd('video')}><Film />Видео</button>
      </ModuleHeader>
      {/* scene strip */}
      <div className="shrink-0 border-b border-border bg-surface/50">
        <div className="flex gap-2 overflow-x-auto px-6 py-3">
          {project.scenes.length === 0 && <span className="hint py-4">Нет сцен — создайте их в Script или Scene Studio.</span>}
          {project.scenes.map((s, i) => {
            const a = project.assets.find((x) => x.id === s.mediaAssetId)
            const sel = s.id === sceneId
            return (
              <button key={s.id} data-testid="visual-scene" onClick={() => selectScene(s.id)} aria-pressed={sel}
                className={`shrink-0 w-[132px] text-left rounded-lg border p-1.5 transition-colors ${sel ? 'selected' : 'border-border bg-surface hover:border-border-strong'}`}>
                <div className="h-[66px] bg-sunken rounded-md overflow-hidden grid place-items-center text-fg-subtle">
                  {a?.kind === 'image' ? <img src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" draggable={false} alt="" />
                    : a?.kind === 'video' ? <video src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" muted preload="metadata" /> : <ImageOff className="w-5 h-5" />}
                </div>
                <div className="flex items-center gap-1 mt-1.5 text-xs"><span className="text-primary-soft font-semibold">{i + 1}</span><span className="truncate">{s.title}</span></div>
              </button>
            )
          })}
        </div>
        {scene && (
          <div className="flex items-center gap-3 px-6 pb-3 flex-wrap">
            <span className="text-sm text-fg-muted">Сцена «<span className="text-fg">{scene.title}</span>»:</span>
            <span className={`badge normal-case tracking-normal max-w-[260px] ${cur ? "badge-success" : "badge-warning"}`}>{cur ? <Link2 /> : <Link2Off />}{cur ? cur.name : 'медиа не привязано'}</span>
            {cur && <button className="btn btn-ghost btn-sm" onClick={() => updateScene(scene.id, { mediaAssetId: undefined, mediaSource: 'none' })}><Link2Off />Отвязать</button>}
            {cur?.kind === 'video' && <button className="btn btn-ghost btn-sm" onClick={() => updateScene(scene.id, { duration: Math.max(0.5, Math.round(cur.duration * 10) / 10) })}><Timer />Длительность = видео</button>}
            <div className="ml-auto flex items-center gap-1">
              <span className="text-xs text-fg-subtle mr-1">Камера</span>
              {QUICK.map((q) => <button key={q.id} className={`btn btn-sm ${scene.camera.preset === q.id ? 'btn-active' : ''}`} onClick={() => updateScene(scene.id, { camera: cameraFromPreset(q.id) })}>{q.label}</button>)}
            </div>
          </div>
        )}
      </div>
      <div className="flex-1 overflow-auto px-6 py-4">
        <div className="flex items-center mb-3">
          <span className="section-title">Медиатека · {lib.length}</span>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-fg-subtle" data-tip="Генерация через Higgsfield, Google AI и других провайдеров — в следующих этапах"><Sparkles className="w-3.5 h-3.5" />AI-генерация — скоро</span>
        </div>
        {lib.length === 0 ? <EmptyState icon={<Upload />} title="Медиатека пуста" text="Импортируйте изображения и видео кнопками сверху или перетащите файлы в это окно. Затем выберите сцену и нажмите на файл." /> : (
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(172px,1fr))' }}>
            {lib.map((a) => {
              const used = project.scenes.filter((s) => s.mediaAssetId === a.id).length
              const isCur = a.id === scene?.mediaAssetId
              return (
                <button key={a.id} data-testid="asset" onClick={() => attach(a)} data-tip={scene ? `Привязать к сцене «${scene.title}»` : 'Выберите сцену, чтобы привязать'}
                  className={`group card overflow-hidden text-left transition-colors ${isCur ? 'selected' : 'hover:border-border-strong'}`}>
                  <div className="relative aspect-video bg-black">
                    {a.kind === 'image' ? <img src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" draggable={false} alt="" />
                      : <video src={window.studio.media.url(project.id, a.file)} className="w-full h-full object-cover" muted preload="metadata" />}
                    <span className="absolute top-1.5 left-1.5 badge badge-neutral bg-black/70 border-transparent">{a.kind === 'video' ? <><Film />{a.duration.toFixed(1)}с</> : <><Image />фото</>}</span>
                    {used > 0 && <span className="absolute top-1.5 right-1.5 badge badge-primary bg-black/70">в сценах: {used}</span>}
                    <div className="absolute inset-0 bg-primary/25 opacity-0 group-hover:opacity-100 transition-opacity grid place-items-center"><span className="badge badge-primary bg-black/70"><Link2 />Привязать</span></div>
                  </div>
                  <div className="px-2.5 py-2"><div className="truncate text-sm">{a.name}</div><div className="text-2xs text-fg-subtle">{a.width}×{a.height}</div></div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </DropZone>
  )
}
