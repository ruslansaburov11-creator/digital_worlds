import React, { useState } from 'react'
import { FileUp, ListPlus, Scissors, Sparkles } from 'lucide-react'
import { countWords, estimateDuration, splitScript } from '../../core/script'
import { useStore } from '../store'
import { confirmDialog } from '../ui-store'
import { ModuleHeader } from '../components/Workspace'

export function ScriptStudio() {
  const { project, edit, say, setModule, selectScene } = useStore()
  const [maxWords, setMaxWords] = useState(45)
  const [wpm, setWpm] = useState(140)
  if (!project) return null
  const words = countWords(project.script)
  const preview = splitScript(project.script, { maxWords, wordsPerMinute: wpm })
  const secs = estimateDuration(project.script, wpm, 0)

  const apply = async (mode: 'replace' | 'append') => {
    if (preview.length === 0) return say('Сценарий пуст — нечего разбивать.', 'warning')
    if (mode === 'replace' && project.scenes.length > 0 && !(await confirmDialog({
      title: `Заменить ${project.scenes.length} сцен(ы)?`, confirmLabel: `Заменить на ${preview.length}`, danger: true,
      message: 'Привязки медиа и озвучки текущих сцен будут потеряны, а звуковые эффекты, привязанные к ним, удалены. Файлы в библиотеке останутся.'
    }))) return
    edit((p) => {
      if (mode === 'replace') { p.scenes = preview; p.audioClips = p.audioClips.filter((c) => !c.anchorSceneId) }
      else p.scenes.push(...preview)
    })
    selectScene(preview[0].id)
    say(`Создано сцен: ${preview.length}`, 'success')
    setModule('scenes')
  }
  const importFile = async () => {
    try {
      const f = await window.studio.script.pickFile()
      if (!f) return
      if (project.script.trim() && !(await confirmDialog({ title: 'Заменить текст сценария?', message: `Текущий текст будет заменён содержимым файла «${f.name}».`, confirmLabel: 'Заменить' }))) return
      edit((p) => { p.script = f.text })
      say(`Импортирован файл ${f.name}`, 'success')
    } catch (e) { say('Не удалось прочитать файл: ' + String(e), 'error') }
  }

  return (
    <div className="h-full flex flex-col">
      <ModuleHeader title="Script Studio" subtitle="Текст ролика и автоматическая разбивка на сцены">
        <button className="btn" onClick={importFile} data-testid="import-script"><FileUp />Импорт .txt / .md</button>
      </ModuleHeader>
      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 flex flex-col p-6 gap-3">
          <textarea data-testid="script-text" aria-label="Текст сценария" spellCheck={false}
            className="textarea flex-1 text-[15px] leading-[1.75] p-5 rounded-lg bg-surface max-w-[860px] w-full mx-auto"
            placeholder={'Вставьте или напишите сценарий.\n\nСцены разделяются пустой строкой либо заголовками:\n  Сцена 1: Название\n  Scene 2\n  ## Заголовок\n\nДлинные абзацы автоматически делятся по предложениям.'}
            value={project.script} onChange={(e) => edit((p) => { p.script = e.target.value })} />
          <div className="flex gap-6 text-xs text-fg-subtle max-w-[860px] w-full mx-auto tabular">
            <span>{words} слов</span><span>≈ {Math.floor(secs / 60)}:{String(Math.round(secs % 60)).padStart(2, '0')} озвучки</span><span>{project.script.length} символов</span>
          </div>
        </div>
        <aside className="w-[300px] shrink-0 border-l border-border p-5 space-y-5 overflow-auto">
          <div>
            <div className="section-title mb-3">Разбивка на сцены</div>
            <div className="card p-4 bg-sunken text-center mb-4">
              <div className="text-2xl font-semibold tabular">{preview.length}</div>
              <div className="text-xs text-fg-muted">сцен получится</div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block"><span className="label">Слов в сцене, макс.</span>
                <input type="number" className="input" min={10} max={300} value={maxWords} onChange={(e) => setMaxWords(+e.target.value || 45)} /></label>
              <label className="block"><span className="label">Темп, слов/мин</span>
                <input type="number" className="input" min={80} max={220} value={wpm} onChange={(e) => setWpm(+e.target.value || 140)} /></label>
            </div>
            <p className="hint mt-2">Темп нужен для оценки длительности каждой сцены.</p>
          </div>
          <div className="space-y-2">
            <button data-testid="split-replace" className="btn btn-primary w-full" disabled={!preview.length} onClick={() => apply('replace')}><Scissors />Разбить на сцены</button>
            <button data-testid="split-append" className="btn w-full" disabled={!preview.length || !project.scenes.length} onClick={() => apply('append')}><ListPlus />Добавить к существующим</button>
            {project.scenes.length > 0 && <p className="hint">Сейчас в проекте {project.scenes.length} сцен. «Разбить» заменит их.</p>}
          </div>
          <div className="card p-4">
            <div className="flex items-center gap-2 font-semibold text-sm"><Sparkles className="w-4 h-4 text-primary-soft" />AI-помощник</div>
            <p className="text-xs text-fg-muted mt-1.5 leading-relaxed">Разбивка и визуальные промпты через Claude, OpenAI или Gemini появятся в следующем этапе. Ключи можно заранее добавить в Настройках.</p>
            <button className="btn btn-sm mt-3" onClick={() => setModule('settings')}>Открыть настройки</button>
          </div>
        </aside>
      </div>
    </div>
  )
}
