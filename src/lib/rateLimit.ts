// HTTP 429 from Supabase Auth, explained to the person and paced. There are NO automatic retries anywhere: one click = one request;
// after a 429 the button stays locked with a visible countdown (kept across a page reload) so the limit is not hit again by impatience.
export type RateKind = "email_cap" | "same_address" | "request_rate";
export interface RateFailure { kind: RateKind; message: string; cooldownSec: number }

interface AuthErrorLike { message?: string; code?: string; status?: number }

/** Returns a description when the error is a rate limit, otherwise null (the caller shows its usual message). */
export function describeRateLimit(error: AuthErrorLike | null | undefined, supportEmail = ""): RateFailure | null {
  if (!error) return null;
  const code = String(error.code ?? "").toLowerCase();
  const msg = String(error.message ?? "").toLowerCase();
  const limited = error.status === 429 || code.includes("rate_limit") || msg.includes("rate limit") || msg.includes("too many") || /only request this after \d+ second/.test(msg);
  if (!limited) return null;

  // "For security purposes, you can only request this after 42 seconds": the same address was asked too soon
  const wait = /after (\d+) second/.exec(msg);
  if (wait) {
    const s = Math.min(3600, Number(wait[1]) + 1);
    return { kind: "same_address", cooldownSec: s, message: `Письмо на этот адрес уже отправлено. Повторить можно через ${s} с. Проверьте «Спам».` };
  }
  // the project-wide e-mail cap (built-in mail: 2 per hour; custom SMTP: the limit set in Auth)
  if (code === "over_email_send_rate_limit" || msg.includes("email rate limit")) {
    return {
      kind: "email_cap", cooldownSec: 120,
      message: `Сейчас слишком много запросов на отправку писем, письмо не ушло. Ваши данные в порядке. Попробуйте ещё раз через 10–15 минут, а если не получится, через час, или напишите нам${supportEmail ? `: ${supportEmail}` : ""}.`,
    };
  }
  // per-address / per-network request limit (sign-ups and sign-ins per five minutes)
  return { kind: "request_rate", cooldownSec: 60, message: "Слишком много попыток за короткое время. Подождите минуту и попробуйте снова." };
}

const KEY = (k: string) => `ld_cooldown_${k}`;
/** seconds left of a lock that survived a reload */
export function cooldownLeft(key: string, now = Date.now()): number {
  try {
    const until = Number(sessionStorage.getItem(KEY(key)) ?? 0);
    return until > now ? Math.ceil((until - now) / 1000) : 0;
  } catch { return 0; }
}
export function startCooldown(key: string, seconds: number, now = Date.now()): void {
  try { sessionStorage.setItem(KEY(key), String(now + seconds * 1000)); } catch { /* storage may be blocked: the in-memory lock still works */ }
}

/**
 * The mail provider (SMTP) refused or failed to send ("Error sending confirmation email", HTTP 500): not the person's fault and not a rate
 * limit of ours. A calm message and a short lock instead of the generic "something went wrong".
 */
export function describeMailFailure(error: AuthErrorLike | null | undefined, supportEmail = ""): RateFailure | null {
  if (!error) return null;
  const msg = String(error.message ?? "").toLowerCase();
  const code = String(error.code ?? "").toLowerCase();
  const mail = /error sending (confirmation|recovery|magic link|email|invite|reauthentication)/.test(msg) || msg.includes("smtp") || (code === "unexpected_failure" && msg.includes("email"));
  if (!mail) return null;
  return { kind: "email_cap", cooldownSec: 60, message: `Письмо сейчас не удалось отправить. Это временный сбой, не ошибка в ваших данных. Попробуйте через несколько минут${supportEmail ? ` или напишите нам: ${supportEmail}` : ""}.` };
}
