import React, { useEffect, useState } from 'react'
import { AlertTriangle, FileText, Film, FolderOpen, Image, Mic, Music, RectangleHorizontal, RectangleVertical, RefreshCw, Wand2 } from 'lucide-react'
import type { FolderSummary } from '../../shared/api'
import type { FrameFormat } from '../../shared/types'
import { PROFILES, getProfile } from '../../shared/profiles'
import { useStore } from '../store'
import { useUi } from '../ui-store'
import { fmtDur } from '../lib'
import { totalDuration } from '../../shared/model'
import { Modal, Spinner } from './ui'

const EXAMPLE = `Моя история/
  01.png   01.mp3     ← картинка и голос сцены 1
  02.mp4   02.mp3     ← видео и голос сцены 2
  03.png   03.txt     ← картинка и текст (без голоса)
  music.mp3           ← фоновая музыка
  script.txt          ← текст сцен, по абзацу на сцену`

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')

export function AutoBuildModal() {
  const open = useUi((s) => s.autobuild)
  const [scan, setScan] = useState<FolderSummary | null>(null)
  const [profileId, setProfileId] = useState(PROFILES[0].id)
  const [format, setFormat] = useState<FrameFormat>(PROFILES[0].format)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState<'' | 'scan' | 'build'>('')
  const [error, setError] = useState('')
  useEffect(() => { if (open) { setError(''); setBusy('') } }, [open])
  const close = () => { if (busy !== 'build') useUi.setState({ autobuild: false }) }

  const doScan = async (pick: boolean) => {
    setBusy('scan'); setError('')
    try {
      const r = pick ? await window.studio.autobuild.pickFolder() : await window.studio.autobuild.rescan()
      if (r) { setScan(r); if (pick || !name) setName(r.name) }
    } catch (e) { setError(errText(e)) }
    setBusy('')
  }
  const pickProfile = (id: string) => { setProfileId(id); setFormat(getProfile(id).format) }
  const build = async () => {
    setBusy('build'); setError('')
    try {
      const p = await window.studio.autobuild.build(profileId, name, format)
      await useStore.getState().adoptProject(p)
      useUi.setState({ autobuild: false })
      useStore.getState().say(`Собрано: ${p.scenes.length} сцен, ${fmtDur(totalDuration(p.scenes))}. Проверьте ролик в предпросмотре, затем «Экспорт».`, 'success')
    } catch (e) { setError(errText(e)) }
    setBusy('')
  }
  const stats = scan && {
    images: scan.scenes.filter((s) => s.visualKind === 'image').length,
    videos: scan.scenes.filter((s) => s.visualKind === 'video').length,
    voices: scan.scenes.filter((s) => s.voice).length,
    texts: scan.scenes.filter((s) => s.text).length
  }
  return (
    <Modal open={open} onClose={close} title="Собрать ролик из папки" width={760} testId="autobuild"
      footer={<>
        <span className="mr-auto text-xs text-fg-subtle">Файлы копируются в проект, исходная папка не меняется. Всё работает локально.</span>
        <button className="btn" onClick={close} disabled={busy === 'build'}>Отмена</button>
        <button data-testid="ab-build" className="btn btn-primary" disabled={!scan || !!busy} onClick={build}>{busy === 'build' ? <Spinner /> : <Wand2 />}Собрать ролик</button>
      </>}>
      <div className="space-y-5">
        {/* 1. folder */}
        <section>
          <div className="flex items-center gap-2 mb-2">
            <span className="label !mb-0">1. Папка с материалами</span>
            <div className="ml-auto flex gap-2">
              {scan && <button className="btn btn-sm" data-testid="ab-rescan" onClick={() => doScan(false)} disabled={!!busy} data-tip="Перечитать папку после изменений"><RefreshCw />Обновить</button>}
              <button className="btn btn-sm btn-primary" data-testid="ab-pick" onClick={() => doScan(true)} disabled={!!busy}>{busy === 'scan' ? <Spinner /> : <FolderOpen />}{scan ? 'Другая папка…' : 'Выбрать папку…'}</button>
            </div>
          </div>
          {!scan ? (
            <div className="card p-4 bg-sunken">
              <p className="text-sm text-fg-muted mb-2">Назовите файлы номерами сцен — программа сама расставит их по порядку, подгонит длительность под голос и добавит музыку и субтитры.</p>
              <pre className="text-xs font-mono text-fg-muted leading-relaxed whitespace-pre overflow-auto">{EXAMPLE}</pre>
              <p className="hint mt-2">Для точного порядка можно положить <code>manifest.json</code>. Подробнее — в README, раздел «Автосборка».</p>
            </div>
          ) : (
            <div className="card p-3" data-testid="ab-summary">
              <div className="flex items-center gap-2 flex-wrap text-sm">
                <span className="font-semibold truncate max-w-[260px]" data-tip={scan.folder}>{scan.name}</span>
                {scan.manifest && <span className="badge badge-primary">manifest.json</span>}
                <span className="badge badge-neutral" data-testid="ab-scene-count">{scan.scenes.length} сцен</span>
                {!!stats!.images && <span className="badge badge-neutral"><Image />{stats!.images}</span>}
                {!!stats!.videos && <span className="badge badge-neutral"><Film />{stats!.videos}</span>}
                <span className={`badge ${stats!.voices ? 'badge-neutral' : 'badge-warning'}`}><Mic />{stats!.voices}</span>
                {!!stats!.texts && <span className="badge badge-neutral"><FileText />{stats!.texts}</span>}
                <span className={`badge ${scan.music ? 'badge-neutral' : 'badge-warning'}`}><Music />{scan.music ?? 'нет музыки'}</span>
              </div>
              <div className="mt-2 max-h-40 overflow-auto rounded-md border border-border">
                <table className="w-full text-xs">
                  <tbody>
                    {scan.scenes.map((s) => (
                      <tr key={s.key} className="border-b border-border last:border-0">
                        <td className="px-2 py-1 text-fg-subtle tabular w-8">{s.key}</td>
                        <td className="px-2 py-1 truncate max-w-[150px]">{s.visual ?? <span className="text-warning">нет кадра</span>}</td>
                        <td className="px-2 py-1 truncate max-w-[110px] text-fg-muted">{s.voice ?? '—'}</td>
                        <td className="px-2 py-1 truncate max-w-[260px] text-fg-muted" title={s.text}>{s.text ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {scan.warnings.length > 0 && (
                <ul className="mt-2 space-y-1" data-testid="ab-warnings">
                  {scan.warnings.map((w, i) => <li key={i} className="flex gap-1.5 text-xs text-warning"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />{w}</li>)}
                </ul>
              )}
              {scan.ignored.length > 0 && <p className="hint mt-1.5">Пропущены: {scan.ignored.join(', ')}</p>}
            </div>
          )}
        </section>

        {/* 2. profile */}
        <section>
          <span className="label">2. Профиль ниши</span>
          <div className="grid grid-cols-2 gap-2">
            {PROFILES.map((p) => (
              <button key={p.id} type="button" data-testid={`ab-profile-${p.id}`} onClick={() => pickProfile(p.id)} className={`card card-hover p-3 text-left ${profileId === p.id ? 'selected' : ''}`}>
                <div className="flex items-center gap-1.5 font-semibold text-sm">{p.format === '9:16' ? <RectangleVertical className="w-3.5 h-3.5 text-fg-subtle" /> : <RectangleHorizontal className="w-3.5 h-3.5 text-fg-subtle" />}{p.name}</div>
                <div className="text-xs text-fg-muted mt-1 leading-snug">{p.description}</div>
              </button>
            ))}
          </div>
        </section>

        {/* 3. output */}
        <section className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">3. Название проекта</span>
            <input className="input" data-testid="ab-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Из имени папки" /></label>
          <div><span className="label">Формат кадра</span>
            <div className="tabs">
              {(['16:9', '9:16'] as const).map((f) => (
                <button type="button" key={f} data-testid={`ab-format-${f}`} className="tab flex items-center justify-center gap-1.5" aria-selected={format === f} onClick={() => setFormat(f)}>
                  {f === '16:9' ? <RectangleHorizontal className="w-4 h-4" /> : <RectangleVertical className="w-4 h-4" />}{f}
                </button>
              ))}
            </div>
          </div>
        </section>

        {error && <p className="text-sm text-danger whitespace-pre-wrap" data-testid="ab-error" role="alert">{error}</p>}
      </div>
    </Modal>
  )
}
