import React, { useEffect, useState } from 'react'
import { Cpu, ExternalLink, KeyRound, Lock, ShieldCheck, Trash2 } from 'lucide-react'
import type { ProviderInfo } from '../../core/providers/types'
import type { SystemInfo } from '../../shared/api'
import { useStore } from '../store'
import { confirmDialog } from '../ui-store'
import { ModuleHeader } from '../components/Workspace'
import { Spinner } from '../components/ui'

const KIND: Record<string, string> = { llm: 'Текст', image: 'Изображения', video: 'Видео', voice: 'Голос' }

export function Settings() {
  const say = useStore((s) => s.say)
  const [providers, setProviders] = useState<ProviderInfo[]>([])
  const [status, setStatus] = useState<Record<string, boolean>>({})
  const [sys, setSys] = useState<SystemInfo | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string | null>(null)
  const reload = async () => setStatus(await window.studio.secrets.status())
  useEffect(() => { void window.studio.providers.list().then(setProviders); void reload(); void window.studio.system.info().then(setSys) }, [])
  const save = async (id: string) => {
    setSaving(id)
    const r = await window.studio.secrets.set(id, drafts[id])
    setSaving(null)
    if (r.ok) { setDrafts({ ...drafts, [id]: '' }); say('Ключ сохранён в защищённом хранилище', 'success'); void reload() } else say(r.error ?? 'Ошибка', 'error')
  }
  return (
    <div className="h-full flex flex-col">
      {window.studio.platform === 'darwin' && !useStore.getState().project && <div className="h-9 shrink-0" style={{ WebkitAppRegion: 'drag' } as any} />}
      <ModuleHeader title="Настройки" subtitle="AI-провайдеры, ключи и сведения о системе" />
      <div className="flex-1 overflow-auto">
        <div className="max-w-[820px] p-6 space-y-8">
          <section>
            <div className="flex items-start gap-3 card p-4 bg-primary/5 border-primary/25">
              <ShieldCheck className="w-5 h-5 text-primary-soft shrink-0 mt-0.5" />
              <div className="text-sm leading-relaxed"><b>Модель BYOK.</b> <span className="text-fg-muted">Вы подключаете собственные ключи, генерации оплачиваются у провайдера напрямую. Ключи шифруются системным хранилищем (Keychain), не показываются в интерфейсе и не пишутся в логи.</span></div>
            </div>
          </section>
          <section>
            <h2 className="text-md font-semibold mb-1">AI-провайдеры</h2>
            <p className="text-sm text-warning mb-4">Адаптеры провайдеров ещё не реализованы. Ключи можно сохранить заранее — сейчас никакие запросы к сторонним сервисам не отправляются.</p>
            <div className="space-y-2">
              {providers.map((p) => (
                <div key={p.id} className="card p-4" data-testid="provider">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-elevated border border-border grid place-items-center"><KeyRound className="w-4 h-4 text-fg-muted" /></div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2"><span className="font-semibold">{p.name}</span>{p.kind.map((k) => <span key={k} className="badge badge-neutral">{KIND[k] ?? k}</span>)}</div>
                      <div className="text-xs text-fg-muted mt-0.5">{p.description}</div>
                    </div>
                    <span className={`badge ${status[p.id] ? 'badge-success' : 'badge-neutral'}`}>{status[p.id] ? <><Lock />ключ сохранён</> : 'нет ключа'}</span>
                    <span className="badge badge-warning">скоро</span>
                  </div>
                  <div className="flex gap-2 mt-3">
                    <input type="password" autoComplete="off" spellCheck={false} aria-label={`${p.name}: ${p.keyLabel}`} className="input" placeholder={status[p.id] ? 'Введите новый ключ, чтобы заменить' : p.keyLabel} value={drafts[p.id] ?? ''}
                      onChange={(e) => setDrafts({ ...drafts, [p.id]: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && drafts[p.id] && save(p.id)} />
                    <button className="btn" disabled={!drafts[p.id] || saving === p.id} onClick={() => save(p.id)}>{saving === p.id && <Spinner />}Сохранить</button>
                    {status[p.id] && <button className="btn btn-danger btn-icon" aria-label="Удалить ключ" data-tip="Удалить ключ" onClick={async () => {
                      if (await confirmDialog({ title: `Удалить ключ ${p.name}?`, message: 'Ключ будет удалён из защищённого хранилища.', confirmLabel: 'Удалить', danger: true })) { await window.studio.secrets.remove(p.id); void reload() }
                    }}><Trash2 /></button>}
                    {p.docsUrl && <a className="btn btn-ghost btn-icon" href={p.docsUrl} target="_blank" rel="noreferrer" aria-label="Документация провайдера" data-tip="Документация провайдера"><ExternalLink /></a>}
                  </div>
                </div>
              ))}
            </div>
          </section>
          <section>
            <h2 className="text-md font-semibold mb-3 flex items-center gap-2"><Cpu className="w-4 h-4 text-fg-muted" />Система</h2>
            {sys ? (
              <dl className="card divide-y divide-border text-sm">
                {[['Версия', `${sys.version} · ${sys.platform}`], ['FFmpeg', sys.ffmpeg], ['Папка данных', sys.dataDir],
                  ['Хранилище ключей', sys.encryptionAvailable ? 'доступно' : 'недоступно — ключи сохранять нельзя'], ['Телеметрия', 'отсутствует · файлы никуда не отправляются']].map(([k, v]) => (
                  <div key={k} className="flex gap-4 px-4 py-2.5"><dt className="w-40 shrink-0 text-fg-muted">{k}</dt><dd className="min-w-0 break-all select-text">{v}</dd></div>
                ))}
              </dl>
            ) : <Spinner />}
          </section>
        </div>
      </div>
    </div>
  )
}
