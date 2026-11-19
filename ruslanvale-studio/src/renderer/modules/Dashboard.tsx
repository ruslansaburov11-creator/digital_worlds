import React, { useEffect, useState } from 'react'
import { VIDEO_TYPES, type FrameFormat, type VideoType } from '../../shared/types'
import { useStore } from '../store'
import { Empty } from '../components/ui'

export function Dashboard() {
  const { summaries, refreshList, createProject, openProject, removeProject } = useStore()
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState<VideoType>('youtube-long')
  const [format, setFormat] = useState<FrameFormat>('16:9')
  useEffect(() => { void refreshList() }, [])
  const label = (t: string) => VIDEO_TYPES.find((v) => v.id === t)?.label ?? t

  return (
    <div className="p-6 overflow-auto h-full">
      <div className="flex items-center mb-5">
        <h1 className="text-xl font-semibold">Проекты</h1>
        <button data-testid="new-project" className="btn btn-primary ml-auto" onClick={() => setCreating(true)}>＋ Новый проект</button>
      </div>
      {creating && (
        <div className="card p-4 mb-5 max-w-xl" data-testid="new-project-form">
          <span className="label">Название</span>
          <input autoFocus data-testid="project-name" className="field mb-3" placeholder="Например: История про старый дом" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div>
              <span className="label">Тип видео</span>
              <select className="field" value={type} onChange={(e) => { const t = e.target.value as VideoType; setType(t); setFormat(VIDEO_TYPES.find((v) => v.id === t)!.defaultFormat) }}>
                {VIDEO_TYPES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <span className="label">Формат кадра</span>
              <select className="field" value={format} onChange={(e) => setFormat(e.target.value as FrameFormat)}>
                <option value="16:9">16:9 — 1920×1080</option>
                <option value="9:16">9:16 — 1080×1920</option>
              </select>
            </div>
          </div>
          <div className="flex gap-2">
            <button data-testid="create-project" className="btn btn-primary" onClick={async () => { await createProject(name, type, format); setCreating(false); setName('') }}>Создать</button>
            <button className="btn" onClick={() => setCreating(false)}>Отмена</button>
          </div>
        </div>
      )}
      {summaries.length === 0 && !creating && <Empty>Проектов пока нет.<br />Нажмите «Новый проект», чтобы начать.</Empty>}
      <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))' }}>
        {summaries.map((s) => (
          <div key={s.id} data-testid="project-card" className="card p-4 hover:border-accent cursor-pointer" onClick={() => openProject(s.id)}>
            <div className="flex items-start gap-2">
              <div className="font-medium text-zinc-100 flex-1 truncate">{s.name}</div>
              <button className="btn btn-sm btn-danger" title="Удалить проект" onClick={(e) => { e.stopPropagation(); void removeProject(s.id) }}>✕</button>
            </div>
            <div className="text-xs text-zinc-400 mt-1">{label(s.videoType)} · {s.format}</div>
            <div className="text-xs text-zinc-500 mt-3">Сцен: {s.sceneCount} · изменён {new Date(s.updatedAt).toLocaleString('ru-RU')}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
