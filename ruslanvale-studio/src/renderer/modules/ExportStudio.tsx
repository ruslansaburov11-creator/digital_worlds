import React from 'react'
import { AlertTriangle, CheckCircle2, Clapperboard, FolderOpen, Gauge, RectangleHorizontal, RectangleVertical, Square, XCircle, Film } from 'lucide-react'
import { findAsset, frameSize, totalDuration } from '../../shared/model'
import { useStore } from '../store'
import { fmtDur } from '../lib'
import { ModuleHeader } from '../components/Workspace'
import { Slider, Tabs } from '../components/ui'
import { buildCues } from '../../shared/subtitles'
import type { SubtitleStyle } from '../../shared/types'

const QUALITY = [
  { id: 'draft', label: 'Черновик', note: 'Половинное разрешение, быстро — для проверки' },
  { id: 'standard', label: 'Стандарт', note: 'Полное разрешение, CRF 20 — для публикации' },
  { id: 'high', label: 'Высокое', note: 'CRF 17, медленнее — максимум качества' }
] as const

function SubtitlesCard() {
  const { project, edit } = useStore()
  if (!project) return null
  const st = project.subtitles
  const set = (patch: Partial<SubtitleStyle>) => edit((p) => { Object.assign(p.subtitles, patch) })
  const cues = st.enabled ? buildCues(project).length : 0
  const hasText = project.scenes.some((s) => s.narration.trim())
  return (
    <section className="card p-5 space-y-4" data-testid="subtitles-card">
      <div className="flex items-center gap-3">
        <span className="font-semibold">Субтитры</span>
        <label className="ml-auto flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" data-testid="subs-enabled" className="accent-[rgb(var(--primary))] w-4 h-4" checked={st.enabled} onChange={(e) => set({ enabled: e.target.checked })} />
          Вшить в видео
        </label>
      </div>
      {!hasText && <p className="hint">Субтитры строятся из текста озвучки сцен — сейчас текста нет.</p>}
      {st.enabled && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">Шрифт</span>
              <select className="select" data-testid="subs-font" value={st.font} onChange={(e) => set({ font: e.target.value as SubtitleStyle['font'] })}>
                <option value="Oswald">Oswald — узкий, кино</option>
                <option value="Inter">Inter ExtraBold — крупный, Shorts</option>
              </select></label>
            <div><span className="label">Положение</span>
              <Tabs value={st.position} onChange={(v) => set({ position: v })} items={[{ id: 'bottom', label: 'Внизу' }, { id: 'middle', label: 'Ниже центра' }]} /></div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Slider label="Размер" testId="subs-size" min={3} max={10} step={0.1} value={st.size} onChange={(v) => set({ size: v })} fmt={(v) => `${v.toFixed(1)}%`} />
            <Slider label="Слов в строке" testId="subs-words" min={1} max={12} step={1} value={st.maxWords} onChange={(v) => set({ maxWords: v })} fmt={(v) => String(v)} />
          </div>
          <div className="flex items-center gap-5 text-sm">
            <label className="flex items-center gap-2">Цвет <input type="color" aria-label="Цвет текста" value={st.color} onChange={(e) => set({ color: e.target.value.toUpperCase() })} className="w-8 h-6 bg-transparent" /></label>
            <label className="flex items-center gap-2">Обводка <input type="color" aria-label="Цвет обводки" value={st.outline} onChange={(e) => set({ outline: e.target.value.toUpperCase() })} className="w-8 h-6 bg-transparent" /></label>
            <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" className="w-4 h-4" checked={st.uppercase} onChange={(e) => set({ uppercase: e.target.checked })} />ПРОПИСНЫЕ</label>
            <span className="ml-auto text-xs text-fg-subtle tabular" data-testid="subs-count">{cues} титров</span>
          </div>
          <p className="hint">Время титров распределяется по длине озвучки сцены. Вид в предпросмотре совпадает с итоговым MP4.</p>
        </>
      )}
    </section>
  )
}

export function ExportStudio() {
  const { project, edit, exportProgress, flush } = useStore()
  if (!project) return null
  const total = totalDuration(project.scenes)
  const q = project.exportSettings.quality
  const { width, height } = frameSize(project.format, q)
  const busy = exportProgress?.phase === 'preparing' || exportProgress?.phase === 'encoding'

  const issues: { level: 'warning' | 'danger'; text: string }[] = []
  if (project.scenes.length === 0) issues.push({ level: 'danger', text: 'В проекте нет сцен.' })
  project.scenes.forEach((s, i) => {
    if (!findAsset(project, s.mediaAssetId)) issues.push({ level: 'warning', text: `Сцена ${i + 1} «${s.title}»: нет изображения/видео — будет чёрный кадр.` })
    const v = findAsset(project, s.voiceAssetId)
    if (v && v.duration > s.duration + 0.05) issues.push({ level: 'warning', text: `Сцена ${i + 1}: озвучка (${v.duration.toFixed(1)} с) длиннее сцены (${s.duration.toFixed(1)} с) — будет обрезана.` })
  })
  if (project.scenes.length && !project.scenes.some((s) => s.voiceAssetId) && project.audioClips.length === 0) issues.push({ level: 'warning', text: 'Нет ни озвучки, ни музыки — видео будет беззвучным.' })

  const start = async () => {
    await flush()
    useStore.setState({ exportProgress: { phase: 'preparing', percent: 0, message: 'Выбор файла…' } })
    const r = await window.studio.exporter.start(project)
    useStore.setState({ exportProgress: r })
  }
  const ep = exportProgress
  return (
    <div className="h-full flex flex-col">
      <ModuleHeader title="Export Studio" subtitle="Готовый MP4 для YouTube, Shorts, Reels и TikTok" />
      <div className="flex-1 overflow-auto">
        <div className="max-w-[880px] p-6 grid gap-5" style={{ gridTemplateColumns: 'minmax(0,1fr) 280px' }}>
          <div className="space-y-5">
            <section className="card p-5 space-y-5">
              <div>
                <span className="label">Формат кадра</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['16:9', '9:16'] as const).map((f) => (
                    <button key={f} data-testid={`format-${f}`} onClick={() => edit((p) => { p.format = f })} disabled={busy}
                      className={`card card-hover p-4 flex items-center gap-3 text-left ${project.format === f ? 'selected' : ''}`}>
                      {f === '16:9' ? <RectangleHorizontal className="w-7 h-7 text-primary-soft" /> : <RectangleVertical className="w-7 h-7 text-primary-soft" />}
                      <div><div className="font-semibold">{f} {f === '16:9' ? 'Горизонтальный' : 'Вертикальный'}</div><div className="text-xs text-fg-muted">{f === '16:9' ? '1920×1080 · YouTube' : '1080×1920 · Shorts, Reels, TikTok'}</div></div>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <span className="label">Качество</span>
                <Tabs value={q} onChange={(v) => edit((p) => { p.exportSettings.quality = v })} items={QUALITY.map((x) => ({ id: x.id, label: x.label }))} />
                <p className="hint mt-2">{QUALITY.find((x) => x.id === q)?.note}</p>
              </div>
            </section>

            <SubtitlesCard />

            <section className="card p-5" data-testid="export-issues">
              <div className="flex items-center gap-2 mb-3"><span className="font-semibold">Проверка проекта</span>
                {issues.length === 0 ? <span className="badge badge-success"><CheckCircle2 />всё готово</span> : <span className="badge badge-warning">замечаний: {issues.length}</span>}</div>
              {issues.length === 0 ? <p className="text-sm text-fg-muted">У всех сцен есть медиа, звук на месте. Можно экспортировать.</p> : (
                <ul className="space-y-1.5 max-h-48 overflow-auto">
                  {issues.map((x, i) => <li key={i} className={`flex gap-2 text-sm ${x.level === 'danger' ? 'text-danger' : 'text-warning'}`}><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />{x.text}</li>)}
                </ul>
              )}
            </section>

            {ep && ep.phase !== 'cancelled' && (
              <section className="card p-5" data-testid="export-status" aria-live="polite">
                <div className="flex items-center gap-2 mb-3">
                  {ep.phase === 'done' ? <CheckCircle2 className="w-5 h-5 text-success" /> : ep.phase === 'error' ? <XCircle className="w-5 h-5 text-danger" /> : <span className="spinner" />}
                  <span className="font-semibold">{ep.phase === 'done' ? 'Видео сохранено' : ep.phase === 'error' ? 'Ошибка экспорта' : 'Экспорт…'}</span>
                  {busy && <span className="ml-auto text-lg font-semibold tabular">{Math.round(ep.percent)}%</span>}
                </div>
                {ep.phase !== 'done' && <div className="h-2 bg-sunken rounded-full overflow-hidden mb-3"><div className={`h-full rounded-full transition-[width] ${ep.phase === 'error' ? 'bg-danger' : 'bg-primary shadow-[0_0_12px_rgb(var(--primary))]'}`} style={{ width: `${ep.phase === 'error' ? 100 : Math.max(2, ep.percent)}%` }} /></div>}
                {ep.message && <p className={`text-sm whitespace-pre-wrap ${ep.phase === 'error' ? 'text-danger' : 'text-fg-muted'}`}>{ep.message}</p>}
                {ep.phase === 'done' && ep.outputPath && (
                  <div className="mt-3 flex items-center gap-3 p-3 rounded-md bg-sunken border border-border">
                    <Film className="w-5 h-5 text-primary-soft shrink-0" /><span className="text-sm truncate flex-1 select-text" data-tip={ep.outputPath}>{ep.outputPath}</span>
                    <button className="btn btn-sm" onClick={() => window.studio.exporter.reveal(ep.outputPath!)}><FolderOpen />Показать в Finder</button>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* summary */}
          <aside className="card p-5 h-fit space-y-4 sticky top-6">
            <div className="flex items-center gap-2 font-semibold"><Clapperboard className="w-4 h-4 text-primary-soft" />Итог</div>
            <dl className="grid grid-cols-2 gap-y-2 text-sm">
              <dt className="text-fg-muted">Контейнер</dt><dd className="text-right">MP4</dd>
              <dt className="text-fg-muted">Видео</dt><dd className="text-right">H.264</dd>
              <dt className="text-fg-muted">Звук</dt><dd className="text-right">AAC 192k</dd>
              <dt className="text-fg-muted">Разрешение</dt><dd className="text-right tabular">{width}×{height}</dd>
              <dt className="text-fg-muted">Частота</dt><dd className="text-right">30 FPS</dd>
              <dt className="text-fg-muted">Длительность</dt><dd className="text-right tabular">{fmtDur(total)}</dd>
              <dt className="text-fg-muted">Сцен</dt><dd className="text-right tabular">{project.scenes.length}</dd>
            </dl>
            <div className="divider" />
            <button data-testid="export-start" className="btn btn-primary btn-lg w-full" disabled={busy || project.scenes.length === 0} onClick={start}><Gauge />Экспортировать MP4</button>
            {busy && <button className="btn btn-danger w-full" onClick={() => window.studio.exporter.cancel()}><Square />Отменить экспорт</button>}
            <p className="hint">Вы выберете папку и имя файла. Рендер идёт локально через FFmpeg — интернет не нужен.</p>
          </aside>
        </div>
      </div>
    </div>
  )
}
