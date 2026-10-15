// What the person is told when linking Telegram fails. Pure and dependency-free (tested in node). Never shows a raw server message; the short
// "code" line holds only safe facts (error code, reason, size / age of the launch data) for the person to quote to support.
export interface LinkFailure { status?: number; code?: string; details?: { reason?: string; facts?: { present?: boolean; length?: number; has_hash?: boolean; has_user?: boolean; has_signature?: boolean; auth_age_seconds?: number | null } } }
export interface LinkMessage { text: string; code: string }

const SUPPORT = "@Yungtus";

export function linkFailureMessage(f: LinkFailure): LinkMessage {
  const code = f.code ?? "error";
  const reason = f.details?.reason;
  const fa = f.details?.facts;
  const facts = fa ? ` · данные: ${fa.present ? "есть" : "нет"}, длина ${fa.length ?? "?"}, hash ${fa.has_hash ? "да" : "нет"}, user ${fa.has_user ? "да" : "нет"}, возраст ${fa.auth_age_seconds ?? "?"} с` : "";
  const tag = `${code}${reason ? "/" + reason : ""}${f.status ? " · HTTP " + f.status : ""}${facts}`;
  const by: Record<string, string> = {
    telegram_invalid: "Не удалось подтвердить данные Telegram. Закройте и снова откройте приложение из бота.",
    telegram_expired: "Сессия Telegram устарела. Откройте кабинет заново через бота.",
    telegram_taken: "Этот Telegram уже привязан к другому аккаунту.",
    account_has_other_telegram: "К этому аккаунту уже привязан другой Telegram. Сначала отвяжите его.",
    account_inactive: `Аккаунт сейчас недоступен. Напишите в поддержку ${SUPPORT}.`,
    unauthenticated: "Сессия входа закончилась. Войдите в аккаунт заново и повторите.",
    link_failed: "Не удалось сохранить привязку. Попробуйте ещё раз через минуту.",
    telegram_not_configured: "Привязка Telegram пока не подключена.",
    network: "Нет связи с сервером. Проверьте интернет и повторите.",
  };
  return { text: by[code] ?? `Не получилось привязать Telegram. Попробуйте ещё раз или напишите ${SUPPORT}.`, code: tag };
}
