import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../lib/api";
import { linkFailureMessage, type LinkFailure } from "../lib/telegramMessages";
import { linkTelegram, telegramStatus, unlinkTelegram, type TelegramStatus } from "../lib/telegramApi";
import { botLink } from "../lib/telegramBot";
import { inTelegram, telegramInitData } from "./telegram";
import { useToast } from "./ui";

/** Account page: which Telegram (if any) is linked to this account. Linking is only possible from inside the Mini App. */
export function TelegramPanel() {
  const toast = useToast();
  const [st, setSt] = useState<TelegramStatus | null | false>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; code: string } | null>(null);
  const inTg = inTelegram();

  const load = useCallback(async () => {
    try { setSt(await telegramStatus()); } catch { setSt(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // still loading: show nothing yet. If the status cannot be read (or the link is not available yet) the person still gets the way into the bot.
  if (st === null) return null;
  const info: TelegramStatus | null = st === false ? null : st;
  const canLink = !!info?.configured;

  // the explanation stays on the screen (a toast alone disappears before it is read) and never contains a raw server message
  const fail = (e: unknown) => {
    const m = linkFailureMessage(e instanceof ApiError ? { status: e.status, code: e.code, details: e.details as LinkFailure["details"] } : { code: "error" });
    setProblem(m); toast(m.text, true);
  };

  async function link() {
    if (busy) return;
    setBusy(true); setProblem(null);
    try { await linkTelegram(telegramInitData()); await load(); toast("Telegram привязан к аккаунту"); } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function unlink() {
    if (busy) return;
    setBusy(true); setProblem(null);
    try { await unlinkTelegram(); await load(); toast("Telegram отвязан"); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  const bot = botLink("link");
  const openBot = (cls: string, text: string) => <a className={`${cls} link-btn`} href={bot} target="_blank" rel="noopener noreferrer">{text}</a>;

  return (
    <section className="panel nc-panel" aria-label="Telegram">
      <div className="panel-title">TELEGRAM</div>
      {info?.linked ? (
        <div className="nc-row">
          <div><b>Telegram подключён{info.username ? ` (@${info.username})` : ""}</b><div className="nc-muted">Это только связь аккаунтов: доступ к модулям не меняется. Отвязать можно в любой момент.</div></div>
          <div className="tg-actions">
            {openBot("btn-secondary", "Открыть бота")}
            <button className="btn-secondary" type="button" disabled={busy} onClick={unlink}>Отвязать</button>
          </div>
        </div>
      ) : canLink && inTg ? (
        <div className="nc-row">
          <div><b>Подключить этот Telegram к аккаунту</b><div className="nc-muted">Вход по-прежнему по почте и паролю. Подключение можно снять в любой момент.</div></div>
          <button className="btn-primary" type="button" disabled={busy || !telegramInitData()} onClick={link}>Привязать</button>
        </div>
      ) : canLink ? (
        <div className="nc-row">
          <div>
            <b>Подключить Telegram</b>
            <ol className="tg-steps">
              <li>Откройте бота и нажмите «Открыть Life Dashboard».</li>
              <li>Войдите в этот же аккаунт: почта и пароль, как на сайте.</li>
              <li>В кабинете, в блоке Telegram, нажмите «Привязать».</li>
            </ol>
          </div>
          {openBot("btn-primary", "Открыть бота")}
        </div>
      ) : (
        <div className="nc-row">
          <div><b>Бот Life Dashboard</b><div className="nc-muted">Откройте приложение прямо из Telegram: тот же аккаунт, те же данные.</div></div>
          {openBot("btn-primary", "Открыть бота")}
        </div>
      )}
      {problem && <div className="tg-problem" role="alert"><div>{problem.text}</div><div className="tg-code">Код для поддержки: {problem.code}</div></div>}
    </section>
  );
}
