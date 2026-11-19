import React, { useEffect, useState } from 'react'
import { RectangleHorizontal, RectangleVertical } from 'lucide-react'
import { VIDEO_TYPES, type FrameFormat, type VideoType } from '../../shared/types'
import { TEMPLATES } from '../../shared/templates'
import { useStore } from '../store'
import { useUi } from '../ui-store'
import { SHORTCUTS } from '../shortcuts'
import { Modal, Kbd, Spinner } from './ui'

export function NewProjectModal() {
  const req = useUi((s) => s.newProject)
  const createProject = useStore((s) => s.createProject)
  const [name, setName] = useState('')
  const [tpl, setTpl] = useState('blank')
  const [type, setType] = useState<VideoType>('youtube-long')
  const [format, setFormat] = useState<FrameFormat>('16:9')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!req) return
    const t = TEMPLATES.find((x) => x.id === (req.templateId ?? 'blank'))!
    setTpl(t.id); setType(t.videoType); setFormat(t.format); setName(''); setBusy(false)
  }, [req])
  const close = () => useUi.setState({ newProject: null })
  const pickTpl = (id: string) => { const t = TEMPLATES.find((x) => x.id === id)!; setTpl(id); setType(t.videoType); setFormat(t.format) }
  const submit = async () => {
    setBusy(true)
    try {
      await createProject(name, type, format, TEMPLATES.find((x) => x.id === tpl)?.script)
      close()
    } catch (e) { useStore.getState().say('Не удалось создать проект: ' + String(e), 'error'); setBusy(false) }
  }
  return (
    <Modal open={!!req} onClose={close} title="Новый проект" width={640} testId="new-project-form"
      footer={<><button className="btn" onClick={close}>Отмена</button>
        <button data-testid="create-project" className="btn btn-primary" disabled={busy} onClick={submit}>{busy && <Spinner />}Создать проект</button></>}>
      <form onSubmit={(e) => { e.preventDefault(); void submit() }} className="space-y-5">
        <label className="block"><span className="label">Название</span>
          <input autoFocus data-testid="project-name" className="input h-10 text-md" placeholder="Например: История про старый дом" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <div>
          <span className="label">Шаблон</span>
          <div className="grid grid-cols-3 gap-2">
            {TEMPLATES.map((t) => (
              <button type="button" key={t.id} data-testid={`tpl-${t.id}`} onClick={() => pickTpl(t.id)}
                className={`card card-hover p-3 text-left ${tpl === t.id ? 'selected' : ''}`}>
                <div className="flex items-center gap-1.5 text-sm font-semibold">{t.format === '9:16' ? <RectangleVertical className="w-3.5 h-3.5 text-fg-subtle" /> : <RectangleHorizontal className="w-3.5 h-3.5 text-fg-subtle" />}{t.name}</div>
                <div className="text-xs text-fg-muted mt-1 leading-snug">{t.description}</div>
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Тип видео</span>
            <select className="select" value={type} onChange={(e) => { const t = e.target.value as VideoType; setType(t); setFormat(VIDEO_TYPES.find((v) => v.id === t)!.defaultFormat) }}>
              {VIDEO_TYPES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
            </select></label>
          <div><span className="label">Формат кадра</span>
            <div className="tabs">
              {(['16:9', '9:16'] as const).map((f) => (
                <button type="button" key={f} className="tab flex items-center justify-center gap-1.5" aria-selected={format === f} onClick={() => setFormat(f)}>
                  {f === '16:9' ? <RectangleHorizontal className="w-4 h-4" /> : <RectangleVertical className="w-4 h-4" />}{f} · {f === '16:9' ? '1920×1080' : '1080×1920'}
                </button>))}
            </div></div>
        </div>
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

export function ShortcutsModal() {
  const open = useUi((s) => s.shortcuts)
  return (
    <Modal open={open} onClose={() => useUi.setState({ shortcuts: false })} title="Горячие клавиши" width={480}>
      <div className="divide-y divide-border">
        {SHORTCUTS.map((s) => (
          <div key={s.keys} className="flex items-center justify-between py-2.5">
            <span className="text-fg-muted">{s.label}</span>
            <span className="flex gap-1">{s.keys.split(' / ').map((k, i) => <React.Fragment key={k}>{i > 0 && <span className="text-fg-subtle">/</span>}<Kbd>{k}</Kbd></React.Fragment>)}</span>
          </div>
        ))}
      </div>
      <p className="hint mt-3">На Windows вместо ⌘ используйте Ctrl.</p>
    </Modal>
  )
}
