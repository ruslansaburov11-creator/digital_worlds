import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { getFirstTouch } from "./attribution";
import { LEGAL_VERSION } from "../legal/operator";
import { setSignedInHint } from "./signedHint";

interface AuthState {
  session: Session | null;
  loading: boolean;
  signUp(email: string, password: string, name?: string): Promise<{ needsConfirmation: boolean }>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

/** Human-readable (Russian) version of the typical Auth errors. Unknown errors never expose technical text. */
export function authMessage(error: { message?: string; code?: string } | null | undefined): string {
  const m = `${error?.code ?? ""} ${error?.message ?? ""}`.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid_credentials")) return "Неверная почта или пароль.";
  if (m.includes("not confirmed") || m.includes("email_not_confirmed")) return "Почта ещё не подтверждена. Откройте письмо от нас и нажмите на ссылку.";
  if (m.includes("already registered") || m.includes("user_already_exists")) return "Этот адрес уже зарегистрирован. Попробуйте войти.";
  if (m.includes("weak_password") || m.includes("password should be")) return "Пароль слишком простой. Нужно не меньше 10 символов.";
  if (m.includes("rate limit") || m.includes("over_email_send_rate_limit") || m.includes("too many")) return "Слишком много попыток. Подождите несколько минут и попробуйте снова.";
  if (m.includes("invalid") && m.includes("email")) return "Проверьте адрес почты.";
  if (m.includes("fetch") || m.includes("network")) return "Нет связи с сервером. Проверьте интернет.";
  return "Не получилось. Попробуйте ещё раз чуть позже.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setSignedInHint(!!data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); setSignedInHint(!!next); });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      session,
      loading,
      async signUp(email, password, name) {
        if (!supabase) throw new Error("not configured");
        const ft = getFirstTouch();
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/`,
            // an allow-list of harmless metadata; the server ignores anything else (role / status can never be set here)
            data: {
              display_name: name?.trim() || undefined,
              legal_accepted_at: new Date().toISOString(),
              legal_version: LEGAL_VERSION,
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              landing_path: window.location.pathname,
              source: ft.source,
              campaign: ft.campaign,
              content: ft.content,
              ref: ft.ref,
            },
          },
        });
        if (error) throw error;
        return { needsConfirmation: !data.session };
      },
      async signIn(email, password) {
        if (!supabase) throw new Error("not configured");
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      },
      async signOut() {
        await supabase?.auth.signOut();
      },
    }),
    [session, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
