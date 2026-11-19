import React from 'react'
import { findAsset, frameSize, totalDuration } from '../../shared/model'
import { useStore } from '../store'
import { fmtDur } from '../lib'

export function ExportStudio() {
  const { project, edit, exportProgress, flush } = useStore()
  if (!project) return null
  const total = totalDuration(project.scenes)
  const q = project.exportSettings.quality
  const { width, height } = frameSize(project.format, q)
  const busy = exportProgress?.phase === 'preparing' || exportProgress?.phase === 'encoding'

  const issues: { level: 'warn' | 'bad'; text: string }[] = []
  if (project.scenes.length === 0) issues.push({ level: 'bad', text: 'В проекте нет сцен.' })
  project.scenes.forEach((s, i) => {
    if (!findAsset(project, s.mediaAssetId)) issues.push({ level: 'warn', text: `Сцена ${i + 1}: нет изображения/видео — будет чёрный кадр.` })
    const v = findAsset(project, s.voiceAssetId)
    if (v && v.duration > s.duration + 0.05) issues.push({ level: 'warn', text: `Сцена ${i + 1}: озвучка (${v.duration.toFixed(1)} с) длиннее сцены (${s.duration.toFixed(1)} с) — будет обрезана.` })
  })
  if (!project.scenes.some((s) => s.voiceAssetId) && project.audioClips.length === 0) issues.push({ level: 'warn', text: 'Нет ни озвучки, ни музыки — видео будет без звука.' })

  const start = async () => {
    await flush()
    const r = await window.studio.exporter.start(project)
    useStore.setState({ exportProgress: r })
  }
  return (
    <div className="p-6 overflow-auto h-full max-w-3xl">
      <h2 className="text-lg font-semibold mb-4">Export Studio</h2>
      <div className="card p-4 mb-4 grid grid-cols-3 gap-4">
        <div><span className="label">Формат кадра</span>
          <select data-testid="export-format" className="field" value={project.format} onChange={(e) => edit((p) => { p.format = e.target.value as any })}>
            <option value="16:9">16:9 — 1920×1080</option><option value="9:16">9:16 — 1080×1920</option></select></div>
        <div><span className="label">Качество</span>
          <select data-testid="export-quality" className="field" value={q} onChange={(e) => edit((p) => { p.exportSettings.quality = e.target.value as any })}>
            <option value="draft">Черновик (быстро, половинное разрешение)</option><option value="standard">Стандарт (CRF 20)</option><option value="high">Высокое (CRF 17, медленно)</option></select></div>
        <div><span className="label">Итог</span><div className="py-1.5 text-zinc-300">MP4 · H.264 + AAC<br />{width}×{height} · 30 FPS · {fmtDur(total)}</div></div>
      </div>
      {issues.length > 0 && (
        <div className="card p-3 mb-4 space-y-1" data-testid="export-issues">
          <div className="panel-title px-0 py-0 mb-1">Проверка перед экспортом</div>
          {issues.map((x, i) => <div key={i} className={x.level === 'bad' ? 'text-bad' : 'text-warn'}>⚠ {x.text}</div>)}
        </div>
      )}
      <div className="flex gap-2 mb-4">
        <button data-testid="export-start" className="btn btn-primary" disabled={busy || project.scenes.length === 0} onClick={start}>🎬 Экспортировать MP4…</button>
        {busy && <button className="btn btn-danger" onClick={() => window.studio.exporter.cancel()}>Отменить</button>}
      </div>
      {exportProgress && exportProgress.phase !== 'cancelled' && (
        <div className="card p-4" data-testid="export-status">
          <div className="h-2 bg-bg-1 rounded overflow-hidden mb-2"><div className={`h-full ${exportProgress.phase === 'error' ? 'bg-bad' : 'bg-accent'}`} style={{ width: `${exportProgress.phase === 'error' ? 100 : exportProgress.percent}%` }} /></div>
          <div className={exportProgress.phase === 'error' ? 'text-bad whitespace-pre-wrap' : 'text-zinc-300 whitespace-pre-wrap'}>
            {exportProgress.phase === 'done' ? '✅ Видео сохранено' : exportProgress.phase === 'error' ? '❌ Ошибка экспорта' : `${Math.round(exportProgress.percent)}%`}
            {exportProgress.message ? `\n${exportProgress.message}` : ''}
          </div>
          {exportProgress.phase === 'done' && exportProgress.outputPath && (
            <div className="mt-2 flex items-center gap-2"><span className="text-xs text-zinc-500 truncate">{exportProgress.outputPath}</span>
              <button className="btn btn-sm" onClick={() => window.studio.exporter.reveal(exportProgress.outputPath!)}>Показать в Finder</button></div>
          )}
        </div>
      )}
    </div>
  )
}
