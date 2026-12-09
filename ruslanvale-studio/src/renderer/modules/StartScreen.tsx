import React, { useEffect } from 'react'
import { ArrowRight, Clapperboard, Download, FileText, Image, Mic, MoreHorizontal, Plus, RectangleHorizontal, RectangleVertical, Trash2, FolderOpen, Wand2 } from 'lucide-react'
import { VIDEO_TYPES } from '../../shared/types'
import { TEMPLATES } from '../../shared/templates'
import { useStore } from '../store'
import { openMenu, useUi } from '../ui-store'
import { LogoMark } from '../components/Logo'

const STEPS = [
  { icon: <FileText />, title: 'Сценарий', text: 'Вставьте текст или импортируйте .txt — он разобьётся на сцены.' },
  { icon: <Image />, title: 'Визуал', text: 'Добавьте изображения и видео, задайте движение камеры.' },
  { icon: <Mic />, title: 'Звук', text: 'Озвучка по сценам, музыка и эффекты на шкале.' },
  { icon: <Download />, title: 'Экспорт', text: 'Готовый MP4 1920×1080 или 1080×1920.' }
]

function timeAgo(t: number) {
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'только что'
  if (m < 60) return `${m} мин назад`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} ч назад`
  return new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function StartScreen() {
  const { summaries, refreshList, openProject, removeProject, project } = useStore()
  useEffect(() => { void refreshList() }, [])
  const newProject = (templateId?: string) => useUi.setState({ newProject: { templateId } })
  const label = (t: string) => VIDEO_TYPES.find((v) => v.id === t)?.label ?? t
  return (
    <div className="relative h-full overflow-auto" data-testid="start-screen">
      <div className="starfield" aria-hidden="true" />
      <div className="aurora w-[720px] h-[420px] -top-40 left-[20%]" aria-hidden="true" />
      {window.studio.platform === 'darwin' && <div className="h-9 sticky top-0" style={{ WebkitAppRegion: 'drag' } as any} />}
      <div className="relative max-w-[1080px] mx-auto px-10 pt-14 pb-16">
        {/* hero */}
        <div className="flex items-end gap-8 flex-wrap">
          <div className="flex-1 min-w-[320px]">
            <div className="flex items-center gap-3 mb-5"><LogoMark size={40} /><span className="badge badge-primary">BYOK · локально</span></div>
            <h1 className="text-3xl font-semibold tracking-tight">RuslanVale <span className="text-primary-soft">AI Studio</span></h1>
            <p className="text-md text-fg-muted mt-3 max-w-[520px]">Сценарий, сцены, визуал, озвучка и музыка — в одном монтажном пространстве. Всё хранится на вашем компьютере.</p>
          </div>
          <div className="flex gap-2">
            {project && <button className="btn btn-lg" onClick={() => useStore.getState().setModule('scenes')}>Вернуться к «{project.name.slice(0, 24)}»</button>}
            <button data-testid="start-autobuild" className="btn btn-lg" onClick={() => useUi.setState({ autobuild: true })} data-tip="Картинки, озвучка и музыка из папки → готовый ролик по профилю ниши"><Wand2 />Собрать из папки</button>
            <button data-testid="new-project" className="btn btn-primary btn-lg" onClick={() => newProject()}><Plus />Новый проект</button>
          </div>
        </div>

        {/* recent */}
        <section className="mt-12">
          <div className="flex items-baseline mb-3"><h2 className="text-lg font-semibold">Недавние проекты</h2><span className="ml-2 text-sm text-fg-subtle">{summaries.length || ''}</span></div>
          {summaries.length === 0 ? (
            <div className="card p-8 flex items-center gap-6 bg-surface/70 backdrop-blur-sm">
              <div className="w-12 h-12 rounded-xl grid place-items-center bg-primary/15 text-primary-soft"><Clapperboard className="w-6 h-6" /></div>
              <div className="flex-1"><div className="font-semibold text-md">Здесь появятся ваши проекты</div><div className="text-fg-muted text-sm mt-0.5">Создайте первый проект с нуля или из шаблона ниже.</div></div>
              <button className="btn btn-primary" onClick={() => newProject()}><Plus />Создать</button>
            </div>
          ) : (
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(240px,1fr))' }}>
              {summaries.map((s) => (
                <div key={s.id} role="button" tabIndex={0} data-testid="project-card" onClick={() => openProject(s.id)} onKeyDown={(e) => e.key === 'Enter' && openProject(s.id)}
                  onContextMenu={(e) => openMenu(e, [
                    { label: 'Открыть', icon: <FolderOpen />, onClick: () => openProject(s.id) },
                    { label: 'Показать в Finder', icon: <FolderOpen />, onClick: () => window.studio.projects.reveal(s.id) },
                    { label: 'Удалить проект…', icon: <Trash2 />, danger: true, onClick: () => removeProject(s.id) }
                  ])}
                  className="group card card-hover p-4 cursor-pointer bg-surface/80 backdrop-blur-sm">
                  <div className="flex items-start gap-3">
                    <div className={`shrink-0 grid place-items-center rounded-md bg-sunken border border-border text-fg-subtle ${s.format === '9:16' ? 'w-8 h-12' : 'w-14 h-9'}`}>
                      {s.format === '9:16' ? <RectangleVertical className="w-4 h-4" /> : <RectangleHorizontal className="w-4 h-4" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate">{s.name}</div>
                      <div className="text-xs text-fg-muted truncate">{label(s.videoType)}</div>
                    </div>
                    <button className="btn btn-ghost btn-icon btn-sm opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label="Действия с проектом"
                      onClick={(e) => { e.stopPropagation(); openMenu(e, [
                        { label: 'Показать в Finder', icon: <FolderOpen />, onClick: () => window.studio.projects.reveal(s.id) },
                        { label: 'Удалить проект…', icon: <Trash2 />, danger: true, onClick: () => removeProject(s.id) }]) }}><MoreHorizontal /></button>
                  </div>
                  <div className="flex items-center justify-between mt-4 text-xs text-fg-subtle">
                    <span>{s.sceneCount} {s.sceneCount === 1 ? 'сцена' : s.sceneCount >= 2 && s.sceneCount <= 4 ? 'сцены' : 'сцен'} · {s.format}</span><span>{timeAgo(s.updatedAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* templates */}
        <section className="mt-12">
          <h2 className="text-lg font-semibold mb-3">Шаблоны</h2>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))' }}>
            {TEMPLATES.filter((t) => t.id !== 'blank').map((t) => (
              <button key={t.id} data-testid={`start-tpl-${t.id}`} onClick={() => newProject(t.id)} className="group card card-hover p-4 text-left bg-surface/80 backdrop-blur-sm">
                <div className="flex items-center justify-between">
                  <span className="badge badge-neutral">{t.format === '9:16' ? <RectangleVertical /> : <RectangleHorizontal />}{t.format}</span>
                  <ArrowRight className="w-4 h-4 text-fg-subtle group-hover:text-primary-soft group-hover:translate-x-0.5 transition" />
                </div>
                <div className="font-semibold mt-3">{t.name}</div>
                <div className="text-xs text-fg-muted mt-1 leading-snug">{t.description}</div>
              </button>
            ))}
          </div>
        </section>

        {/* quick start (informational) */}
        <section className="mt-12">
          <h2 className="text-lg font-semibold mb-3">Быстрый старт</h2>
          <ol className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(220px,1fr))' }}>
            {STEPS.map((s, i) => (
              <li key={s.title} className="card p-4 bg-surface/60">
                <div className="flex items-center gap-2.5"><span className="w-7 h-7 rounded-md grid place-items-center bg-primary/15 text-primary-soft [&>svg]:w-4 [&>svg]:h-4">{s.icon}</span>
                  <span className="text-xs text-fg-subtle font-semibold">Шаг {i + 1}</span></div>
                <div className="font-semibold mt-3">{s.title}</div>
                <div className="text-sm text-fg-muted mt-1 leading-snug">{s.text}</div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
