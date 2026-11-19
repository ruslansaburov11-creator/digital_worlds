import React from 'react'
import { AlertTriangle, Mic, Timer, Upload, Wand2 } from 'lucide-react'
import { useStore } from '../store'
import { AudioPreviewButton, DropZone, fmtDur, pickAndAdd } from '../lib'
import { EmptyState, Slider } from '../components/ui'
import { ModuleHeader } from '../components/Workspace'

export function VoiceStudio() {
  const { project, updateScene, edit, say, selectScene, sceneId, setModule } = useStore()
  if (!project) return null
  const audio = project.assets.filter((a) => a.kind === 'audio')
  const voicedCount = project.scenes.filter((s) => s.voiceAssetId).length
  const autoAttach = () => {
    const free = project.scenes.filter((s) => !s.voiceAssetId)
    const unused = audio.filter((a) => !project.scenes.some((s) => s.voiceAssetId === a.id) && !project.audioClips.some((c) => c.assetId === a.id))
    const n = Math.min(free.length, unused.length)
    if (!n) return say('Нет сцен без озвучки или неиспользованных аудиофайлов.', 'warning')
    edit((p) => { for (let k = 0; k < n; k++) p.scenes.find((x) => x.id === free[k].id)!.voiceAssetId = unused[k].id })
    say(`Озвучка привязана к сценам: ${n}`, 'success')
  }
  return (
    <DropZone kinds={['audio']} label="Отпустите, чтобы импортировать озвучку" className="h-full flex flex-col">
      <ModuleHeader title="Voice Studio" subtitle={`Озвучка сцен · ${voicedCount} из ${project.scenes.length} озвучено`}>
        <span className="badge badge-neutral" data-tip="Синтез речи через ElevenLabs API появится в следующих этапах">ElevenLabs — скоро</span>
        <button className="btn" onClick={autoAttach} data-tip="Неиспользованные аудиофайлы по порядку → сцены без озвучки"><Wand2 />Привязать по порядку</button>
        <button data-testid="import-voice" className="btn btn-primary" onClick={() => pickAndAdd('audio')}><Upload />Импорт MP3 / WAV</button>
      </ModuleHeader>
      <div className="flex-1 overflow-auto px-6 py-4">
        {project.scenes.length === 0 ? <EmptyState icon={<Mic />} title="Сначала создайте сцены" text="Озвучка привязывается к сценам." action={<button className="btn" onClick={() => setModule('script')}>Открыть Script Studio</button>} /> : (
          <div className="space-y-2 max-w-[1100px]">
            {project.scenes.map((s, i) => {
              const a = project.assets.find((x) => x.id === s.voiceAssetId)
              const tooLong = a && a.duration > s.duration + 0.05
              const sel = s.id === sceneId
              return (
                <div key={s.id} onClick={() => selectScene(s.id)} data-testid="voice-row"
                  className={`grid items-center gap-4 p-3 rounded-lg border cursor-pointer transition-colors ${sel ? 'selected' : 'border-border bg-surface hover:border-border-strong'}`}
                  style={{ gridTemplateColumns: '28px minmax(160px,1fr) 240px 160px auto' }}>
                  <span className="text-sm font-semibold text-primary-soft tabular text-center">{i + 1}</span>
                  <div className="min-w-0">
                    <div className="truncate font-medium">{s.title}</div>
                    <div className="truncate text-xs text-fg-muted">{s.narration || 'Нет текста озвучки'}</div>
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    {a ? <AudioPreviewButton file={a.file} volume={s.voiceVolume} /> : <span className="w-7 h-7 grid place-items-center text-fg-subtle"><Mic className="w-4 h-4" /></span>}
                    <select data-testid="voice-select" aria-label={`Озвучка сцены ${i + 1}`} className="select" value={s.voiceAssetId ?? ''} onChange={(e) => updateScene(s.id, { voiceAssetId: e.target.value || undefined })}>
                      <option value="">— без озвучки —</option>
                      {audio.map((x) => <option key={x.id} value={x.id}>{x.name} ({fmtDur(x.duration)})</option>)}
                    </select>
                  </div>
                  <div onClick={(e) => e.stopPropagation()}><Slider value={s.voiceVolume} min={0} max={2} onChange={(v) => updateScene(s.id, { voiceVolume: v })} /><div className="text-2xs text-fg-subtle tabular mt-0.5">Громкость {Math.round(s.voiceVolume * 100)}%</div></div>
                  <div className="flex items-center gap-2 justify-end min-w-[190px]">
                    {a && <span className={`text-xs tabular ${tooLong ? 'text-warning' : 'text-fg-subtle'}`} data-tip={tooLong ? 'Озвучка длиннее сцены и будет обрезана при экспорте' : undefined}>
                      {tooLong && <AlertTriangle className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />}{a.duration.toFixed(1)}с / {s.duration.toFixed(1)}с</span>}
                    {a && <button data-testid="fit-voice" className={`btn btn-sm ${tooLong ? 'border-warning/60 text-warning' : ''}`} data-tip="Длительность сцены = длине озвучки"
                      onClick={(e) => { e.stopPropagation(); updateScene(s.id, { duration: Math.max(0.5, Math.round(a.duration * 10) / 10 + 0.2) }) }}><Timer />Подогнать</button>}
                  </div>
                </div>
              )
            })}
            <p className="hint pt-2">Озвучка начинается вместе со сценой. Если она длиннее сцены, при экспорте обрезается — «Подогнать» решает это.</p>
          </div>
        )}
      </div>
    </DropZone>
  )
}
