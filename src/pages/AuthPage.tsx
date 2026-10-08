import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "../components/AppShell";
import { authMessage, useAuth } from "../lib/auth";
import { backendConfigured } from "../lib/supabase";
import { startPurchase } from "../lib/purchase";

const NEXT_KEY = "dw_after_auth";

/** Only same-site destinations are accepted from the URL (no open redirect). */
function safeNext(raw: string | null): string | null {
  if (!raw) return null;
  if (/^buy:[a-z0-9][a-z0-9_-]{0,62}$/.test(raw)) return raw;
  if (/^\/app(\/[a-z0-9-]*)?$/.test(raw)) return raw;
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

export async function followNext(next: string | null): Promise<string | null> {
  if (next?.startsWith("buy:")) return startPurchase(next.slice(4));
  window.location.assign(next ?? "/app");
  return null;
}

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const { session, loading, signIn, signUp } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const next = safeNext(new URLSearchParams(window.location.search).get("next"));

  useEffect(() => {
    if (!loading && session) void followNext(next ?? takeNext()).then((m) => m && setError(m));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, session]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (mode === "register") {
      if (password.length < 10) return setError("Пароль должен быть не короче 10 символов.");
      if (!agree) return setError("Нужно принять условия, чтобы продолжить.");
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
      setError(authMessage(err as { message?: string; code?: string }));
    } finally {
      setBusy(false);
    }
  }

  const other = mode === "login" ? "/register" : "/login";
  const otherWithNext = next ? `${other}?next=${encodeURIComponent(next)}` : other;

  return (
    <AppShell>
      <section className="app-card auth-card">
        {!backendConfigured && <p className="app-error">Вход временно недоступен.</p>}
        {sent ? (
          <>
            <h1>Проверьте почту</h1>
            <p className="app-muted">
              Мы отправили письмо на <b>{email}</b>. Нажмите на ссылку в нём, чтобы подтвердить адрес. После этого вы попадёте в личный кабинет{next?.startsWith("buy:") ? " и сможете продолжить покупку" : ""}.
            </p>
            <p className="app-muted">Не пришло? Загляните в «Спам» и подождите пару минут.</p>
          </>
        ) : (
          <>
            <h1>{mode === "login" ? "Вход" : "Регистрация"}</h1>
            {next?.startsWith("buy:") && <p className="app-muted">Чтобы купить, сначала {mode === "login" ? "войдите" : "создайте аккаунт"}: так доступ будет закреплён за вами.</p>}
            <form onSubmit={submit} className="auth-form">
              {mode === "register" && (
                <label>Имя (необязательно)
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="given-name" />
                </label>
              )}
              <label>Электронная почта
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </label>
              <label>Пароль{mode === "register" ? " (не короче 10 символов)" : ""}
                <input type="password" required minLength={mode === "register" ? 10 : undefined} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} />
              </label>
              {mode === "register" && (
                <label className="auth-check">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                  <span>Принимаю условия публичной оферты и политику конфиденциальности</span>
                </label>
              )}
              {error && <p className="app-error" role="alert">{error}</p>}
              <button className="btn btn-primary" disabled={busy || !backendConfigured}>{busy ? "Подождите…" : mode === "login" ? "Войти" : "Создать аккаунт"}</button>
            </form>
            <p className="app-muted">
              {mode === "login" ? "Нет аккаунта? " : "Уже есть аккаунт? "}
              <a href={otherWithNext}>{mode === "login" ? "Зарегистрироваться" : "Войти"}</a>
            </p>
          </>
        )}
      </section>
    </AppShell>
  );
}
