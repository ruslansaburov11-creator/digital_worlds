import React from 'react'
import { totalDuration } from '../../shared/model'
import type { MediaAsset } from '../../shared/types'
import { useStore } from '../store'
import { usePlay } from '../playback'
import { AudioPreviewButton, DropZone, fmtDur, pickAndAdd } from '../lib'
import { Empty } from '../components/ui'

export function SoundStudio() {
  const { project, sceneId, addClip, removeClip, selectClip, clipId, say } = useStore()
  if (!project) return null
  const audio = project.assets.filter((a) => a.kind === 'audio')
  const total = totalDuration(project.scenes)
  const addMusic = (a: MediaAsset) => {
    const start = Math.min(usePlay.getState().time, Math.max(0, total - 1))
    addClip({ kind: 'music', assetId: a.id, start, trimStart: 0, duration: Math.max(0.5, Math.min(a.duration, Math.max(total - start, 1))), volume: 0.35, fadeIn: 1, fadeOut: 2, loop: false })
    say('Музыка добавлена на дорожку A2')
  }
  const addSfx = (a: MediaAsset) => {
    const anchor = sceneId ?? project.scenes[0]?.id
    if (!anchor) return say('Сначала создайте сцену — SFX привязывается к сцене.', 'error')
    addClip({ kind: 'sfx', assetId: a.id, anchorSceneId: anchor, start: 0, trimStart: 0, duration: Math.max(0.1, a.duration), volume: 1, fadeIn: 0, fadeOut: 0, loop: false })
    say('Эффект добавлен на дорожку A3 (в начало выбранной сцены)')
  }
  return (
    <DropZone kinds={['audio']} className="h-full flex flex-col">
      <div className="flex items-center gap-2 p-4 pb-2 flex-wrap">
        <h2 className="text-lg font-semibold mr-2">Sound Studio</h2>
        <button data-testid="import-audio" className="btn" onClick={() => pickAndAdd('audio')}>🎵 Импорт музыки / SFX</button>
        <span className="text-xs text-zinc-500 ml-auto">Музыка ставится в позицию курсора, эффект — в начало выбранной сцены. Затем двигайте клипы на шкале.</span>
      </div>
      <div className="flex-1 overflow-auto p-4 pt-2 grid gap-4" style={{ gridTemplateColumns: '1fr 1fr' }}>
        <div>
          <div className="panel-title px-0">Аудиофайлы</div>
          {audio.length === 0 && <Empty>Импортируйте MP3/WAV.</Empty>}
          <div className="space-y-2">
            {audio.map((a) => (
              <div key={a.id} data-testid="audio-asset" className="card p-2 flex items-center gap-2">
                <AudioPreviewButton file={a.file} />
                <div className="flex-1 min-w-0"><div className="truncate">{a.name}</div><div className="text-[10px] text-zinc-500">{fmtDur(a.duration)}</div></div>
                <button data-testid="add-music" className="btn btn-sm" onClick={() => addMusic(a)}>＋ Музыка</button>
                <button data-testid="add-sfx" className="btn btn-sm" onClick={() => addSfx(a)}>＋ SFX</button>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div className="panel-title px-0">На шкале</div>
          {project.audioClips.length === 0 && <Empty>Клипов нет. Добавьте файл слева.</Empty>}
          <div className="space-y-2">
            {project.audioClips.map((c) => {
              const a = project.assets.find((x) => x.id === c.assetId)
              return (
                <div key={c.id} onClick={() => selectClip(c.id)} className={`card p-2 flex items-center gap-2 ${c.id === clipId ? 'border-accent' : ''}`}>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${c.kind === 'music' ? 'bg-emerald-800' : 'bg-amber-800'}`}>{c.kind === 'music' ? 'музыка' : 'SFX'}</span>
                  <div className="flex-1 min-w-0 truncate">{a?.name}</div>
                  <span className="text-[11px] text-zinc-500">{Math.round(c.volume * 100)}% · fade {c.fadeIn}/{c.fadeOut}</span>
                  <button className="btn btn-sm btn-danger" onClick={(e) => { e.stopPropagation(); removeClip(c.id) }}>✕</button>
                </div>
              )
            })}
          </div>
          <div className="text-xs text-zinc-500 mt-3">Громкость, fade in/out, обрезка и зацикливание — на панели свойств справа (выберите клип).</div>
        </div>
      </div>
    </DropZone>
  )
}
