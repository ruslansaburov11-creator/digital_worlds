import { useEffect, useRef, useState, type FormEvent } from "react";
import { supabase, backendConfigured } from "../../lib/supabase";
import { Link } from "../router";
import { Shell } from "../Shell";
import { readLinkParams } from "../urlHash";
import { describeRateLimit } from "../../lib/rateLimit";
import { OPERATOR } from "../../legal/operator";
import { useCooldown } from "../useCooldown";

// Password recovery with Supabase Auth only (no own reset system): e-mail -> link -> this page -> new password.
export const MIN_PASSWORD = 10;

/** /forgot-password: the e-mail form. The answer is always the same, whether or not the address has an account. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState(() => new URLSearchParams(window.location.search).get("email") ?? "");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cool, setCool] = useState(0);
  const limited = useCooldown("forgot");

  useEffect(() => {
    if (cool <= 0) return;
    const t = window.setTimeout(() => setCool(cool - 1), 1000);
    return () => window.clearTimeout(t);
  }, [cool]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || cool > 0 || limited.left > 0 || !supabase) return;
    setError(null);
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Проверьте адрес почты.");
    setBusy(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setBusy(false);
    const limit = describeRateLimit(err as { message?: string; code?: string; status?: number } | null, OPERATOR.email);
    if (limit && limit.kind === "same_address") { limited.lock(limit.cooldownSec); setSent(true); setCool(limit.cooldownSec); return; }   // looks exactly like success: the form never reveals which addresses have an account
    if (limit) { limited.lock(limit.cooldownSec); return setError(limit.message); }
    const m = `${(err as { code?: string } | null)?.code ?? ""} ${err?.message ?? ""}`.toLowerCase();
    if (err && (m.includes("fetch") || m.includes("network"))) return setError("Нет связи с сервером. Проверьте интернет.");
    // any other answer (including "unknown address") looks exactly like success: the form never reveals which addresses have accounts
    setSent(true);
    setCool(60);
  }

  return (
    <Shell plain>
      <div className="auth-wrap">
        <section className="panel auth-card">
          <div className="tk-title">ВОССТАНОВЛЕНИЕ ПАРОЛЯ</div>
          {sent ? (
            <>
              <p className="muted-text">Если этот адрес зарегистрирован, мы отправили на него письмо со ссылкой для смены пароля. Ссылка действует 1 час и работает один раз.</p>
              <p className="muted-text">Не пришло? Проверьте «Спам» и подождите пару минут. Повторно отправить можно через {cool > 0 ? `${cool} с` : "несколько секунд"}.</p>
              <button className="btn-secondary" type="button" disabled={cool > 0 || busy} onClick={() => setSent(false)}>Отправить ещё раз</button>
            </>
          ) : (
            <>
              <div className="tk-subtitle">Укажите почту аккаунта: пришлём ссылку для нового пароля.</div>
              <form onSubmit={submit} className="auth-form" noValidate>
                <div className="modal-field"><label htmlFor="fpEmail">Электронная почта</label><input id="fpEmail" type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="btn-primary auth-submit" disabled={busy || limited.left > 0 || !backendConfigured}>{busy ? "Отправляем…" : limited.left > 0 ? `Повторить можно через ${limited.left} с` : "Отправить ссылку"}</button>
              </form>
            </>
          )}
          <p className="muted-text"><Link to="/login" className="text-link">← Вернуться ко входу</Link></p>
        </section>
      </div>
    </Shell>
  );
}

type Stage = "checking" | "ready" | "invalid" | "done";

/** /reset-password: opened from the e-mail link. Supabase has already turned the link into a short recovery session. */
export function ResetPasswordPage() {
  const link = useRef(readLinkParams()).current;
  const [stage, setStage] = useState<Stage>(link.errorCode ? "invalid" : link.type === "recovery" && link.hasToken ? "checking" : "invalid");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (stage !== "checking" || !supabase) return;
    let alive = true;
    let tries = 0;
    const poll = async () => {
      const { data } = await supabase!.auth.getSession();
      if (!alive) return;
      if (data.session) return setStage("ready");
      if (++tries > 20) return setStage("invalid");     // ~5 s: the link could not be turned into a session
      window.setTimeout(poll, 250);
    };
    void poll();
    return () => { alive = false; };
  }, [stage]);

  const tooShort = pw.length > 0 && pw.length < MIN_PASSWORD;
  const mismatch = pw2.length > 0 && pw !== pw2;
  const valid = pw.length >= MIN_PASSWORD && pw === pw2;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy || !supabase) return;
    setBusy(true); setError(null);
    const { error: err } = await supabase.auth.updateUser({ password: pw });
    if (err) {
      setBusy(false);
      const m = `${(err as { code?: string }).code ?? ""} ${err.message}`.toLowerCase();
      if (m.includes("same_password") || m.includes("different from the old")) return setError("Новый пароль должен отличаться от старого.");
      if (m.includes("weak_password") || m.includes("password should be")) return setError(`Пароль слишком простой: нужно не меньше ${MIN_PASSWORD} символов.`);
      if (m.includes("session") || m.includes("jwt") || m.includes("expired") || m.includes("not authenticated")) return setStage("invalid");
      return setError("Не получилось сменить пароль. Попробуйте ещё раз.");
    }
    // the recovery proved the e-mail: every OTHER session of this account is closed, this one stays signed in
    await supabase.auth.signOut({ scope: "others" }).catch(() => {});
    setBusy(false);
    setStage("done");
    window.setTimeout(() => window.location.replace("/habits"), 1500);
  }

  return (
    <Shell plain>
      <div className="auth-wrap">
        <section className="panel auth-card">
          {stage === "checking" && (<><div className="tk-title">ПРОВЕРЯЕМ ССЫЛКУ…</div><div className="ld-spinner" aria-hidden /></>)}
          {stage === "invalid" && (
            <>
              <div className="tk-title">ССЫЛКА НЕ РАБОТАЕТ</div>
              <p className="muted-text">Ссылка для смены пароля устарела или уже использована. Запросите новую — она придёт на почту.</p>
              <Link to="/forgot-password" className="btn-primary link-btn">Запросить новую ссылку</Link>
            </>
          )}
          {stage === "ready" && (
            <>
              <div className="tk-title">НОВЫЙ ПАРОЛЬ</div>
              <div className="tk-subtitle">Придумайте пароль не короче {MIN_PASSWORD} символов.</div>
              <form onSubmit={submit} className="auth-form" noValidate>
                <div className="modal-field">
                  <label htmlFor="rpPw">Новый пароль</label>
                  <input id="rpPw" type="password" autoFocus autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} aria-invalid={tooShort} />
                  {tooShort && <div className="field-error">Нужно не меньше {MIN_PASSWORD} символов (сейчас {pw.length}).</div>}
                </div>
                <div className="modal-field">
                  <label htmlFor="rpPw2">Повторите пароль</label>
                  <input id="rpPw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} aria-invalid={mismatch} />
                  {mismatch && <div className="field-error">Пароли не совпадают.</div>}
                </div>
                {error && <p className="form-error" role="alert">{error}</p>}
                <button className="btn-primary auth-submit" disabled={!valid || busy}>{busy ? "Сохраняем…" : "Сохранить пароль"}</button>
              </form>
            </>
          )}
          {stage === "done" && (<><div className="tk-title">ПАРОЛЬ ИЗМЕНЁН</div><p className="muted-text">Входим в Life Dashboard…</p><div className="ld-spinner" aria-hidden /></>)}
        </section>
      </div>
    </Shell>
  );
}
