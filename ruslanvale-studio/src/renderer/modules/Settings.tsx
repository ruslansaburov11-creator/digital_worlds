import React, { useEffect, useState } from 'react'
import type { ProviderInfo } from '../../core/providers/types'
import type { SystemInfo } from '../../shared/api'
import { useStore } from '../store'

export function Settings() {
  const say = useStore((s) => s.say)
  const [providers, setProviders] = useState<ProviderInfo[]>([])
  const [status, setStatus] = useState<Record<string, boolean>>({})
  const [sys, setSys] = useState<SystemInfo | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const reload = async () => setStatus(await window.studio.secrets.status())
  useEffect(() => { void window.studio.providers.list().then(setProviders); void reload(); void window.studio.system.info().then(setSys) }, [])
  return (
    <div className="p-6 overflow-auto h-full max-w-3xl">
      <h2 className="text-lg font-semibold mb-1">Настройки</h2>
      <p className="text-zinc-400 mb-4">Модель BYOK: вы подключаете собственные ключи, генерации оплачиваются у провайдера напрямую. Ключи шифруются системным хранилищем (macOS Keychain) и никогда не показываются в интерфейсе и не пишутся в логи.</p>
      <div className="panel-title px-0">AI-провайдеры</div>
      <div className="card p-3 mb-2 text-xs text-warn">Адаптеры провайдеров <b>ещё не реализованы</b> (Этап 1 — только архитектура). Ключи можно сохранить заранее; ни один запрос к сторонним сервисам сейчас не отправляется, платные генерации невозможны.</div>
      <div className="space-y-2 mb-6">
        {providers.map((p) => (
          <div key={p.id} className="card p-3" data-testid="provider">
            <div className="flex items-center gap-2"><b>{p.name}</b>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-bg-4 text-zinc-300">{p.kind.join(' · ')}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-yellow-900/60 text-warn">{p.status === 'planned' ? 'адаптер: запланирован' : 'доступен'}</span>
              <span className={`ml-auto text-xs ${status[p.id] ? 'text-ok' : 'text-zinc-500'}`}>{status[p.id] ? '🔒 ключ сохранён' : 'ключ не задан'}</span></div>
            <div className="text-xs text-zinc-500 my-1">{p.description}</div>
            <div className="flex gap-2">
              <input type="password" autoComplete="off" className="field" placeholder={p.keyLabel} value={drafts[p.id] ?? ''} onChange={(e) => setDrafts({ ...drafts, [p.id]: e.target.value })} />
              <button className="btn" disabled={!drafts[p.id]} onClick={async () => {
                const r = await window.studio.secrets.set(p.id, drafts[p.id])
                if (r.ok) { setDrafts({ ...drafts, [p.id]: '' }); say('Ключ сохранён в защищённом хранилище'); void reload() } else say(r.error ?? 'Ошибка', 'error')
              }}>Сохранить</button>
              {status[p.id] && <button className="btn btn-danger" onClick={async () => { await window.studio.secrets.remove(p.id); void reload() }}>Удалить</button>}
            </div>
          </div>
        ))}
      </div>
      <div className="panel-title px-0">О системе</div>
      {sys && <div className="card p-3 text-xs space-y-1 text-zinc-300">
        <div>Версия: {sys.version} · {sys.platform}</div><div>FFmpeg: {sys.ffmpeg}</div>
        <div>Данные: <span className="select-text">{sys.dataDir}</span></div>
        <div>Защищённое хранилище ключей: {sys.encryptionAvailable ? 'доступно' : <span className="text-warn">недоступно (ключи сохранять нельзя)</span>}</div>
        <div>Телеметрия и аналитика: отсутствуют. Файлы никуда не отправляются.</div></div>}
    </div>
  )
}
