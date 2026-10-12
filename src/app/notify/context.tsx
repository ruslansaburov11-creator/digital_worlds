import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "../../lib/auth";
import { browserTimezone, loadTimezone, saveTimezone } from "./api";
import { deviceStatus, disablePush, enablePush, permission, pushSupport, registerServiceWorker, type EnableResult, type PushSupport } from "./push";

interface NotifyState {
  support: PushSupport;
  perm: ReturnType<typeof permission>;
  subscribed: boolean | null;     // null = not known yet
  timezone: string | null;
  setTimezone(tz: string): Promise<void>;
  enable(): Promise<EnableResult>;
  disable(): Promise<void>;
  refresh(): Promise<void>;
}
const Ctx = createContext<NotifyState | null>(null);
export const useNotify = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error("useNotify must be used inside <NotifyProvider>");
  return c;
};

/** the state of notifications on THIS device and the user's time zone (read from the profile, never guessed silently) */
export function NotifyProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [perm, setPerm] = useState(permission());
  const [timezone, setTz] = useState<string | null>(null);
  const support = useMemo(pushSupport, []);

  useEffect(() => { void registerServiceWorker(); }, []);

  const refresh = useCallback(async () => {
    setPerm(permission());
    setSubscribed(uid ? (await deviceStatus()).subscribed : false);
  }, [uid]);

  useEffect(() => {
    if (!uid) { setSubscribed(null); setTz(null); return; }
    let alive = true;
    void refresh();
    loadTimezone(uid).then((t) => alive && setTz(t)).catch(() => {});
    return () => { alive = false; };
  }, [uid, refresh]);

  // the permission can be revoked in the browser settings at any time: look again when the tab comes back
  useEffect(() => {
    const on = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, [refresh]);

  const value = useMemo<NotifyState>(() => ({
    support, perm, subscribed, timezone,
    async setTimezone(tz) { if (!uid) return; await saveTimezone(uid, tz); setTz(tz); },
    async enable() {
      const r = await enablePush();
      // a new account has the default "UTC": use the browser's zone instead, and tell the user (they can change it)
      if (r === "ok" && uid && (timezone === "UTC" || timezone === null) && browserTimezone() !== "UTC") {
        try { await saveTimezone(uid, browserTimezone()); setTz(browserTimezone()); } catch { /* the user can set it by hand */ }
      }
      await refresh();
      return r;
    },
    async disable() { await disablePush(); await refresh(); },
    refresh,
  }), [support, perm, subscribed, timezone, uid, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
