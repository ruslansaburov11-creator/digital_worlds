import { useEffect, useState, type FormEvent } from "react";
import { authMessage, useAuth } from "../../lib/auth";
import { backendConfigured } from "../../lib/supabase";
import { startPurchase } from "../../lib/purchase";
import { siteUrl } from "../../lib/surface";
import { Link } from "../router";
import { Shell } from "../Shell";
import { describeMailFailure, describeRateLimit } from "../../lib/rateLimit";
import { OPERATOR } from "../../legal/operator";
import { useCooldown } from "../useCooldown";

const NEXT_KEY = "dw_after_auth";

/** Only same-app destinations are accepted from the URL (no open redirect). */
function safeNext(raw: string | null): string | null {
  if (!raw) return null;
  if (/^buy:[a-z0-9][a-z0-9_-]{0,62}$/.test(raw)) return raw;
  if (/^\/(app\/)?(habits|today|tasks|finance|week|analytics|admin|account)?$/.test(raw)) return raw.replace(/^\/app/, "") || "/";
  return null;
}

export function rememberNext(next: string): void {
  try { localStorage.setItem(NEXT_KEY, next); } catch { /* ignore */ }
}
export function takeNext(): string | null {
  try {
    const v = safeNext(localStorage.getItem(NEXT_KEY));
    localStorage.removeItem(NEXT_KEY);
    return v;
  } catch { return null; }
}

async function followNext(next: string | null): Promise<string | null> {
  if (next?.startsWith("buy:")) return startPurchase(next.slice(4));
  window.location.replace(!next || next === "/" ? "/habits" : next);   // replace: "back" must not return to the sign-in form
  return null;
}

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { session, loading, signIn, signUp } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [agreeOffer, setAgreeOffer] = useState(false);
  const [agreeData, setAgreeData] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const cooldown = useCooldown(`auth_${mode}`);
  const next = safeNext(new URLSearchParams(window.location.search).get("next"));

  useEffect(() => {
    if (!loading && session) void followNext(next ?? takeNext()).then((m) => m && setError(m));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, session]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || cooldown.left > 0) return;                  // one click = one request; a locked form sends nothing
    setError(null);
    if (mode === "register") {
      if (password.length < 10) return setError("Пароль должен быть не короче 10 символов.");
      if (!agreeOffer) return setError("Нужно принять условия Публичной оферты.");
      if (!agreeData) return setError("Нужно дать согласие на обработку персональных данных.");
    }
    setBusy(true);
    try {
      if (mode === "login") {
        await signIn(email, password);
      } else {
        if (next) rememberNext(next);
        const r = await signUp(email, password, name);
        if (r.needsConfirmation) setSent(true);
      }
    } catch (err) {
      const limit = describeRateLimit(err as { message?: string; code?: string; status?: number }, OPERATOR.email) ?? describeMailFailure(err as { message?: string; code?: string }, OPERATOR.email);
      if (limit) { setError(limit.message); cooldown.lock(limit.cooldownSec); }
      else setError(authMessage(err as { message?: string; code?: string }));
    } finally {
      setBusy(false);
    }
  }

  const other = mode === "login" ? "/register" : "/login";
  const otherWithNext = next ? `${other}?next=${encodeURIComponent(next)}` : other;

  return (
    <Shell plain>
      <div className="auth-wrap">
        <section className="panel auth-card">
          {!backendConfigured && <p className="form-error">Вход временно недоступен.</p>}
          {sent ? (
            <>
              <div className="tk-title">ПРОВЕРЬТЕ ПОЧТУ</div>
              <p className="muted-text">Мы отправили письмо на <b>{email}</b>. Нажмите на ссылку в нём, чтобы подтвердить адрес. После этого вы попадёте в Life Dashboard{next?.startsWith("buy:") ? " и сможете продолжить покупку" : ""}.</p>
              <p className="muted-text">Не пришло? Загляните в «Спам» и подождите пару минут.</p>
            </>
          ) : (
            <>
              <div className="tk-title">{mode === "login" ? "ВХОД" : "РЕГИСТРАЦИЯ"}</div>
              <div className="tk-subtitle">{mode === "login" ? "Войдите в свой Life Dashboard." : "Создайте аккаунт Life Dashboard."}</div>
              {next?.startsWith("buy:") && <p className="muted-text">Чтобы купить, сначала {mode === "login" ? "войдите" : "создайте аккаунт"}: так доступ будет закреплён за вами.</p>}
              <form onSubmit={submit} className="auth-form">
                {mode === "register" && (
                  <div className="modal-field"><label htmlFor="aName">Имя (необязательно)</label><input id="aName" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="given-name" /></div>
                )}
                <div className="modal-field"><label htmlFor="aEmail">Электронная почта</label><input id="aEmail" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></div>
                <div className="modal-field"><label htmlFor="aPass">Пароль{mode === "register" ? " (не короче 10 символов)" : ""}</label><input id="aPass" type="password" required minLength={mode === "register" ? 10 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} /></div>
                {mode === "register" && (
                  <>
                    <label className="check-line"><input type="checkbox" required checked={agreeOffer} onChange={(e) => setAgreeOffer(e.target.checked)} /><span>Я принимаю условия <a href={siteUrl("/legal/offer")} target="_blank" rel="noopener noreferrer" className="text-link">Публичной оферты</a></span></label>
                    <label className="check-line"><input type="checkbox" required checked={agreeData} onChange={(e) => setAgreeData(e.target.checked)} /><span>Я даю <a href={siteUrl("/legal/consent")} target="_blank" rel="noopener noreferrer" className="text-link">согласие на обработку персональных данных</a> и ознакомился с <a href={siteUrl("/legal/privacy")} target="_blank" rel="noopener noreferrer" className="text-link">Политикой конфиденциальности</a></span></label>
                  </>
                )}
                {mode === "login" && <div className="forgot-line"><Link to={email ? `/forgot-password?email=${encodeURIComponent(email)}` : "/forgot-password"} className="text-link">Забыли пароль?</Link></div>}
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="btn-primary auth-submit" disabled={busy || cooldown.left > 0 || !backendConfigured}>{busy ? "Подождите…" : cooldown.left > 0 ? `Повторить можно через ${cooldown.left} с` : mode === "login" ? "Войти" : "Создать аккаунт"}</button>
              </form>
              <p className="muted-text">{mode === "login" ? "Нет аккаунта? " : "Уже есть аккаунт? "}<Link to={otherWithNext} className="text-link">{mode === "login" ? "Зарегистрироваться" : "Войти"}</Link></p>
            </>
          )}
        </section>
      </div>
    </Shell>
  );
}
