import React, { useState } from 'react'
import { AudioLines, Mic, Music2, Plus, SlidersVertical, Trash2, Upload, Waves } from 'lucide-react'
import { totalDuration } from '../../shared/model'
import type { MediaAsset, Project } from '../../shared/types'
import { useStore } from '../store'
import { usePlay } from '../playback'
import { AudioPreviewButton, DropZone, fmtDur, pickAndAdd } from '../lib'
import { EmptyState, Tabs } from '../components/ui'
import { ModuleHeader } from '../components/Workspace'

type Role = 'voice' | 'music' | 'sfx' | 'free'
function roleOf(p: Project, a: MediaAsset): Role {
  if (p.scenes.some((s) => s.voiceAssetId === a.id)) return 'voice'
  const c = p.audioClips.find((x) => x.assetId === a.id)
  return c ? c.kind : 'free'
}
const ROLE: Record<Role, { icon: React.ReactNode; label: string; color: string }> = {
  voice: { icon: <Mic />, label: 'Голос', color: 'track-voice' },
  music: { icon: <Music2 />, label: 'Музыка', color: 'track-music' },
  sfx: { icon: <Waves />, label: 'Эффект', color: 'track-sfx' },
  free: { icon: <AudioLines />, label: 'Не используется', color: 'fg-subtle' }
}

function Fader({ value, onChange, color }: { value: number; onChange: (v: number) => void; color: string }) {
  return (
    <input type="range" aria-label="Громкость" className="range fader" min={0} max={2} step={0.01} value={value}
      style={{ ['--p' as any]: `${(value / 2) * 100}%` }}
      onChange={(e) => onChange(+e.target.value)} onDoubleClick={() => onChange(1)} />
  )
}

function Strip({ title, sub, color, icon, volume, onVolume, selected, onSelect, fades, onRemove, testId }: {
  title: string; sub: string; color: string; icon: React.ReactNode; volume: number; onVolume: (v: number) => void; selected: boolean; onSelect: () => void
  fades?: { fadeIn: number; fadeOut: number; set: (p: { fadeIn?: number; fadeOut?: number }) => void }; onRemove?: () => void; testId?: string
}) {
  return (
    <div data-testid={testId} onClick={onSelect} className={`w-[124px] shrink-0 flex flex-col items-center rounded-lg border p-2.5 pt-0 cursor-pointer transition-colors ${selected ? 'selected' : 'border-border bg-surface hover:border-border-strong'}`}>
      <div className="h-1 w-full rounded-b mb-2.5" style={{ background: `rgb(var(--${color}))` }} />
      <div className="flex items-center gap-1.5 w-full [&>svg]:w-3.5 [&>svg]:h-3.5" style={{ color: `rgb(var(--${color}))` }}>{icon}<span className="text-2xs font-semibold uppercase tracking-wide truncate">{sub}</span></div>
      <div className="text-xs font-medium w-full truncate mt-0.5 mb-2" data-tip={title}>{title}</div>
      <div className="flex items-end gap-2 h-[124px]" onClick={(e) => e.stopPropagation()}>
        <div className="flex flex-col justify-between h-[120px] text-2xs text-fg-subtle tabular text-right"><span>200</span><span>100</span><span>0</span></div>
        <Fader value={volume} onChange={onVolume} color={color} />
      </div>
      <div className="text-md font-semibold tabular mt-1.5">{Math.round(volume * 100)}%</div>
      {fades && (
        <div className="w-full mt-2 space-y-1.5" onClick={(e) => e.stopPropagation()}>
          {(['fadeIn', 'fadeOut'] as const).map((k) => (
            <label key={k} className="flex items-center gap-1 text-2xs text-fg-muted">
              <span className="w-7">{k === 'fadeIn' ? 'In' : 'Out'}</span>
              <input type="range" className="range h-4 flex-1" min={0} max={10} step={0.1} value={fades[k]} style={{ ['--p' as any]: `${fades[k] * 10}%` }} onChange={(e) => fades.set({ [k]: +e.target.value })} aria-label={k === 'fadeIn' ? 'Fade in' : 'Fade out'} />
              <span className="w-7 text-right tabular">{fades[k].toFixed(1)}</span>
            </label>
          ))}
        </div>
      )}
      {onRemove && <button className="btn btn-ghost btn-icon btn-sm mt-1.5 text-fg-subtle hover:text-danger" aria-label="Удалить клип" data-tip="Удалить клип со шкалы" onClick={(e) => { e.stopPropagation(); onRemove() }}><Trash2 /></button>}
    </div>
  )
}

export function SoundStudio() {
  const { project, sceneId, clipId, addClip, removeClip, selectClip, selectScene, updateClip, updateScene, say } = useStore()
  const [filter, setFilter] = useState<'all' | Role>('all')
  if (!project) return null
  const audio = project.assets.filter((a) => a.kind === 'audio')
  const shown = audio.filter((a) => filter === 'all' || roleOf(project, a) === filter)
  const total = totalDuration(project.scenes)
  const addMusic = (a: MediaAsset) => {
    const start = Math.min(usePlay.getState().time, Math.max(0, total - 1))
    addClip({ kind: 'music', assetId: a.id, start, trimStart: 0, duration: Math.max(0.5, Math.min(a.duration, Math.max(total - start, 1))), volume: 0.35, fadeIn: 1, fadeOut: 2, loop: false })
    say('Музыка добавлена на дорожку «Музыка» с позиции курсора', 'success')
  }
  const addSfx = (a: MediaAsset) => {
    const anchor = sceneId ?? project.scenes[0]?.id
    if (!anchor) return say('Сначала создайте сцену — эффект привязывается к сцене.', 'error')
    addClip({ kind: 'sfx', assetId: a.id, anchorSceneId: anchor, start: 0, trimStart: 0, duration: Math.max(0.1, a.duration), volume: 1, fadeIn: 0, fadeOut: 0, loop: false })
    say('Эффект добавлен в начало выбранной сцены', 'success')
  }
  const voiced = project.scenes.map((s, i) => ({ s, i })).filter(({ s }) => project.assets.some((a) => a.id === s.voiceAssetId))

  return (
    <DropZone kinds={['audio']} label="Отпустите, чтобы импортировать аудио" className="h-full flex flex-col">
      <ModuleHeader title="Sound Studio" subtitle="Музыка, звуковые эффекты и баланс громкости">
        <button data-testid="import-audio" className="btn btn-primary" onClick={() => pickAndAdd('audio')}><Upload />Импорт MP3 / WAV</button>
      </ModuleHeader>
      <div className="flex-1 min-h-0 flex">
        {/* library */}
        <section className="w-[min(420px,45%)] shrink-0 border-r border-border flex flex-col min-h-0" aria-label="Аудиобиблиотека">
          <div className="p-3 border-b border-border">
            <Tabs value={filter} onChange={setFilter} items={[{ id: 'all', label: 'Все' }, { id: 'music', label: 'Музыка' }, { id: 'sfx', label: 'Эффекты' }, { id: 'voice', label: 'Голос' }, { id: 'free', label: 'Новые' }]} />
          </div>
          <div className="flex-1 overflow-auto p-2 space-y-1">
            {audio.length === 0 ? <EmptyState icon={<Music2 />} title="Аудио пока нет" text="Импортируйте музыку и звуковые эффекты (MP3, WAV, M4A) или перетащите файлы сюда." /> :
              shown.length === 0 ? <div className="hint p-4 text-center">В этой категории файлов нет.</div> :
              shown.map((a) => {
                const r = ROLE[roleOf(project, a)]
                return (
                  <div key={a.id} data-testid="audio-asset" className="group flex items-center gap-3 p-2 rounded-lg border border-transparent hover:bg-surface hover:border-border">
                    <AudioPreviewButton file={a.file} />
                    <span className="w-8 h-8 shrink-0 rounded-md grid place-items-center [&>svg]:w-4 [&>svg]:h-4" style={{ background: `rgb(var(--${r.color}) / 0.14)`, color: `rgb(var(--${r.color}))` }} data-tip={r.label}>{r.icon}</span>
                    <div className="flex-1 min-w-0">
                      <div className="truncate font-medium" data-tip={a.name}>{a.name.replace(/\.[^.]+$/, '')}</div>
                      <div className="text-xs text-fg-subtle">{a.name.split('.').pop()?.toUpperCase()} · {fmtDur(a.duration)}</div>
                    </div>
                    <div className="flex gap-1">
                      <button data-testid="add-music" className="btn btn-sm" data-tip="На дорожку «Музыка» с позиции курсора" onClick={() => addMusic(a)}><Plus />Музыка</button>
                      <button data-testid="add-sfx" className="btn btn-sm" data-tip="Эффект в начало выбранной сцены" onClick={() => addSfx(a)}><Plus />SFX</button>
                    </div>
                  </div>
                )
              })}
          </div>
        </section>
        {/* mixer */}
        <section className="flex-1 min-w-0 flex flex-col" aria-label="Микшер">
          <div className="flex items-center gap-2 px-4 h-11 border-b border-border">
            <SlidersVertical className="w-4 h-4 text-fg-muted" /><span className="font-semibold">Микшер</span>
            <span className="hint ml-2">Двойной клик по фейдеру — 100%. Подробные настройки клипа — справа.</span>
          </div>
          {voiced.length === 0 && project.audioClips.length === 0 ? (
            <EmptyState icon={<SlidersVertical />} title="Микшер пуст" text="Добавьте файл из библиотеки на дорожку «Музыка» или «SFX», либо привяжите озвучку к сценам." />
          ) : (
            <div className="flex-1 overflow-auto p-4">
              <div className="flex gap-2 items-start">
                {project.audioClips.map((c) => {
                  const a = project.assets.find((x) => x.id === c.assetId)
                  return <Strip key={c.id} testId="mixer-strip" title={a?.name ?? '—'} sub={c.kind === 'music' ? 'Музыка' : 'Эффект'} color={c.kind === 'music' ? 'track-music' : 'track-sfx'} icon={c.kind === 'music' ? <Music2 /> : <Waves />}
                    volume={c.volume} onVolume={(v) => updateClip(c.id, { volume: v })} selected={c.id === clipId} onSelect={() => selectClip(c.id)}
                    fades={{ fadeIn: c.fadeIn, fadeOut: c.fadeOut, set: (p) => updateClip(c.id, p) }} onRemove={() => removeClip(c.id)} />
                })}
                {voiced.length > 0 && project.audioClips.length > 0 && <div className="w-px self-stretch bg-border mx-1" />}
                {voiced.map(({ s, i }) => (
                  <Strip key={s.id} title={s.title} sub={`Голос · ${i + 1}`} color="track-voice" icon={<Mic />} volume={s.voiceVolume}
                    onVolume={(v) => updateScene(s.id, { voiceVolume: v })} selected={!clipId && s.id === sceneId} onSelect={() => selectScene(s.id)} />
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </DropZone>
  )
}
