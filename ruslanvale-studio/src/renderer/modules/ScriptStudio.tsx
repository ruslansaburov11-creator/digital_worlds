import React, { useState } from 'react'
import { countWords, estimateDuration, splitScript } from '../../core/script'
import { useStore } from '../store'

export function ScriptStudio() {
  const { project, edit, say, setModule, selectScene } = useStore()
  const [maxWords, setMaxWords] = useState(45)
  const [wpm, setWpm] = useState(140)
  if (!project) return null
  const words = countWords(project.script)
  const preview = splitScript(project.script, { maxWords, wordsPerMinute: wpm })

  const apply = (mode: 'replace' | 'append') => {
    if (preview.length === 0) return say('Сценарий пуст — нечего разбивать.', 'error')
    if (mode === 'replace' && project.scenes.length > 0 &&
      !window.confirm(`Заменить текущие ${project.scenes.length} сцен(ы) новыми (${preview.length})?\nПривязки медиа и озвучки этих сцен будут потеряны, а аудиоклипы, привязанные к ним — удалены.`)) return
    edit((p) => {
      if (mode === 'replace') { p.scenes = preview; p.audioClips = p.audioClips.filter((c) => !c.anchorSceneId) }
      else p.scenes.push(...preview)
    })
    selectScene(preview[0].id)
    say(`Создано сцен: ${preview.length}`)
    setModule('scenes')
  }

  const importFile = async () => {
    try {
      const f = await window.studio.script.pickFile()
      if (!f) return
      if (project.script.trim() && !window.confirm('Заменить текущий текст сценария содержимым файла?')) return
      edit((p) => { p.script = f.text })
      say(`Импортирован файл ${f.name}`)
    } catch (e) { say(String(e), 'error') }
  }

  return (
    <div className="h-full flex flex-col p-4 gap-3">
      <div className="flex items-center gap-2">
        <h2 className="text-lg font-semibold mr-2">Script Studio</h2>
        <button className="btn" onClick={importFile} data-testid="import-script">📄 Импорт .txt / .md</button>
        <span className="text-zinc-500 text-xs ml-auto">{words} слов · ≈ {estimateDuration(project.script, wpm, 0).toFixed(0)} с озвучки · предпросмотр разбивки: {preview.length} сцен</span>
      </div>
      <textarea data-testid="script-text" className="field flex-1 resize-none leading-relaxed text-[14px] font-sans" spellCheck={false}
        placeholder={'Вставьте или напишите сценарий.\n\nСцены разделяются пустой строкой, либо заголовками вида «Сцена 1: Название», «Scene 2», «## Заголовок».\nДлинные абзацы автоматически делятся по предложениям.'}
        value={project.script} onChange={(e) => edit((p) => { p.script = e.target.value })} />
      <div className="card p-3 flex flex-wrap items-end gap-4">
        <div><span className="label">Макс. слов в сцене</span><input type="number" className="field w-24" min={10} max={300} value={maxWords} onChange={(e) => setMaxWords(+e.target.value || 45)} /></div>
        <div><span className="label">Темп речи, слов/мин</span><input type="number" className="field w-24" min={80} max={220} value={wpm} onChange={(e) => setWpm(+e.target.value || 140)} /></div>
        <button data-testid="split-replace" className="btn btn-primary" onClick={() => apply('replace')}>Разбить на сцены (заменить)</button>
        <button data-testid="split-append" className="btn" onClick={() => apply('append')}>Добавить сцены в конец</button>
        <div className="text-xs text-zinc-500 max-w-md ml-auto">
          🤖 Разбивка и визуальные промпты через LLM (Claude / OpenAI / Gemini) — <b>не подключены</b> на этом этапе. Подключение ключей: «Настройки → Провайдеры».
        </div>
      </div>
    </div>
  )
}
