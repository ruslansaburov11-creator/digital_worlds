import React from 'react'
import { useStore } from '../store'
import { AudioPreviewButton, DropZone, fmtDur, pickAndAdd } from '../lib'
import { NumField, Empty } from '../components/ui'

export function VoiceStudio() {
  const { project, updateScene, edit, say, selectScene, sceneId } = useStore()
  if (!project) return null
  const audio = project.assets.filter((a) => a.kind === 'audio')
  const autoAttach = () => {
    const free = project.scenes.filter((s) => !s.voiceAssetId)
    const unused = audio.filter((a) => !project.scenes.some((s) => s.voiceAssetId === a.id) && !project.audioClips.some((c) => c.assetId === a.id))
    const n = Math.min(free.length, unused.length)
    if (!n) return say('Нет свободных сцен или неиспользованных аудиофайлов.', 'error')
    edit((p) => { for (let k = 0; k < n; k++) p.scenes.find((x) => x.id === free[k].id)!.voiceAssetId = unused[k].id })
    say(`Озвучка привязана к сценам: ${n}`)
  }
  return (
    <DropZone kinds={['audio']} className="h-full flex flex-col">
      <div className="flex items-center gap-2 p-4 pb-2 flex-wrap">
        <h2 className="text-lg font-semibold mr-2">Voice Studio</h2>
        <button data-testid="import-voice" className="btn" onClick={() => pickAndAdd('audio')}>🎙 Импорт озвучки (MP3 / WAV)</button>
        <button className="btn" onClick={autoAttach}>Привязать по порядку</button>
        <span className="text-xs text-zinc-500 ml-auto" title="Синтез речи через ElevenLabs API ещё не подключён">ElevenLabs: не подключён (архитектура готова)</span>
      </div>
      <div className="flex-1 overflow-auto p-4 pt-2 space-y-2">
        {project.scenes.length === 0 && <Empty>Сначала создайте сцены.</Empty>}
        {project.scenes.map((s, i) => {
          const a = project.assets.find((x) => x.id === s.voiceAssetId)
          const tooLong = a && a.duration > s.duration + 0.05
          return (
            <div key={s.id} onClick={() => selectScene(s.id)} data-testid="voice-row" className={`card p-3 flex gap-3 items-center ${s.id === sceneId ? 'border-accent' : ''}`}>
              <div className="w-6 text-center text-zinc-500 font-semibold">{i + 1}</div>
              <div className="flex-1 min-w-0">
                <div className="truncate text-zinc-200">{s.title}</div>
                <div className="truncate text-xs text-zinc-500">{s.narration || '— нет текста —'}</div>
              </div>
              <select data-testid="voice-select" className="field w-56" value={s.voiceAssetId ?? ''} onChange={(e) => updateScene(s.id, { voiceAssetId: e.target.value || undefined })}>
                <option value="">— без озвучки —</option>
                {audio.map((x) => <option key={x.id} value={x.id}>{x.name} ({fmtDur(x.duration)})</option>)}
              </select>
              {a && <AudioPreviewButton file={a.file} volume={s.voiceVolume} />}
              <div className="w-28 text-xs text-zinc-400">Громк. {Math.round(s.voiceVolume * 100)}%
                <input type="range" min={0} max={2} step={0.05} className="w-full accent-[#7c5cff]" value={s.voiceVolume} onChange={(e) => updateScene(s.id, { voiceVolume: +e.target.value })} /></div>
              {a && <div className="w-24"><NumField value={s.duration} min={0.5} unit="с" onChange={(v) => updateScene(s.id, { duration: v })} /></div>}
              {a && <button data-testid="fit-voice" className={`btn btn-sm ${tooLong ? 'border-warn text-warn' : ''}`} title={tooLong ? 'Озвучка длиннее сцены и будет обрезана' : 'Длительность сцены = длине озвучки'}
                onClick={(e) => { e.stopPropagation(); updateScene(s.id, { duration: Math.max(0.5, Math.round(a.duration * 10) / 10 + 0.2) }) }}>Подогнать сцену{tooLong ? ' ⚠' : ''}</button>}
            </div>
          )
        })}
        <div className="text-xs text-zinc-500 pt-2">Загружено аудиофайлов: {audio.length}. Озвучка начинается вместе со сценой. Если озвучка длиннее сцены — при экспорте она обрезается (кнопка «Подогнать сцену» исправляет это).</div>
      </div>
    </DropZone>
  )
}
