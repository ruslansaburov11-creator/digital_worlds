import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../lib/api";
import { linkTelegram, telegramStatus, unlinkTelegram, type TelegramStatus } from "../lib/telegramApi";
import { inTelegram, telegramInitData } from "./telegram";
import { useToast } from "./ui";

const LINK_ERRORS: Record<string, string> = {
  telegram_taken: "Этот Telegram уже привязан к другому аккаунту. Сначала отвяжите его там.",
  account_has_other_telegram: "К аккаунту уже привязан другой Telegram. Сначала отвяжите его.",
  telegram_expired: "Данные Telegram устарели. Закройте Mini App и откройте его снова.",
  telegram_invalid: "Не удалось подтвердить данные Telegram. Откройте приложение из Telegram ещё раз.",
  telegram_not_configured: "Привязка Telegram пока не подключена.",
};

/** Account page: which Telegram (if any) is linked to this account. Linking is only possible from inside the Mini App. */
export function TelegramPanel() {
  const toast = useToast();
  const [st, setSt] = useState<TelegramStatus | null | false>(null);
  const [busy, setBusy] = useState(false);
  const inTg = inTelegram();

  const load = useCallback(async () => {
    try { setSt(await telegramStatus()); } catch { setSt(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  // nothing to offer: unknown state, not configured and nothing linked, or the status could not be read
  if (st === null || st === false) return null;
  if (!st.configured && !st.linked) return null;

  const fail = (e: unknown) => toast(e instanceof ApiError ? (LINK_ERRORS[e.code] ?? e.message) : "Не получилось. Попробуйте ещё раз.", true);

  async function link() {
    if (busy) return;
    setBusy(true);
    try { await linkTelegram(telegramInitData()); await load(); toast("Telegram привязан к аккаунту"); } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function unlink() {
    if (busy) return;
    setBusy(true);
    try { await unlinkTelegram(); await load(); toast("Telegram отвязан"); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  return (
    <section className="panel nc-panel" aria-label="Telegram">
      <div className="panel-title">TELEGRAM</div>
      {st.linked ? (
        <div className="nc-row">
          <div><b>Telegram привязан{st.username ? ` (@${st.username})` : ""}</b><div className="nc-muted">Это только связь аккаунтов: доступ к модулям не меняется.</div></div>
          <button className="btn-secondary" type="button" disabled={busy} onClick={unlink}>Отвязать</button>
        </div>
      ) : inTg ? (
        <div className="nc-row">
          <div><b>Привязать этот Telegram к аккаунту</b><div className="nc-muted">Вход по-прежнему по почте и паролю. Привязку можно снять в любой момент.</div></div>
          <button className="btn-primary" type="button" disabled={busy || !telegramInitData()} onClick={link}>Привязать</button>
        </div>
      ) : (
        <div className="nc-muted">Чтобы привязать Telegram, откройте Life Dashboard из Telegram и зайдите в этот аккаунт.</div>
      )}
    </section>
  );
}
