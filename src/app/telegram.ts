// Telegram Mini App compatibility: the SAME app, opened from Telegram, adapts to the Telegram window. One codebase, the normal
// Supabase sign-in, no Telegram identity is read or trusted (initData is never used for access). Outside Telegram nothing here runs
// and the Telegram script is never loaded.
import { INITIAL_HASH } from "./urlHash";
interface TgWebApp {
  initData?: string;
  ready(): void; expand(): void; close(): void;
  colorScheme?: "light" | "dark";
  isVersionAtLeast?(v: string): boolean;
  setHeaderColor?(c: string): void; setBackgroundColor?(c: string): void;
  disableVerticalSwipes?(): void;
  openLink?(url: string, opts?: { try_instant_view?: boolean }): void;
  onEvent?(name: string, cb: () => void): void; offEvent?(name: string, cb: () => void): void;
  safeAreaInset?: { top: number; bottom: number; left: number; right: number };
  contentSafeAreaInset?: { top: number; bottom: number; left: number; right: number };
  viewportStableHeight?: number;
  BackButton?: { show(): void; hide(): void; onClick(cb: () => void): void; offClick(cb: () => void): void };
}
declare global { interface Window { Telegram?: { WebApp?: TgWebApp } } }

const KEY = "ld_in_telegram";
const SCRIPT = "https://telegram.org/js/telegram-web-app.js";

/** Telegram appends launch parameters (tgWebAppData, tgWebAppPlatform...) to the URL hash; remember it for the rest of the visit */
export function inTelegram(): boolean {
  if (typeof window === "undefined") return false;
  // the real client: the SDK has the signed launch data. This is the surest sign, whatever the address looks like after navigation
  if (window.Telegram?.WebApp?.initData) { try { sessionStorage.setItem(KEY, "1"); } catch { /* ignore */ } return true; }
  try {
    if (/[#&]tgWebApp(Data|Platform|Version)=/.test(window.location.hash)) sessionStorage.setItem(KEY, "1");
    return sessionStorage.getItem(KEY) === "1";
  } catch {
    return /[#&]tgWebApp(Data|Platform|Version)=/.test(window.location.hash);
  }
}

const app = () => window.Telegram?.WebApp;

function loadScript(): Promise<void> {
  if (app()) return Promise.resolve();
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = SCRIPT; s.async = true;
    s.onload = () => resolve(); s.onerror = () => resolve();     // a blocked script simply leaves the app as a normal web page
    document.head.appendChild(s);
  });
}

function syncSafeArea() {
  const a = app(); if (!a) return;
  const r = document.documentElement.style;
  const px = (n?: number) => `${Math.max(0, n ?? 0)}px`;
  r.setProperty("--tg-safe-top", px((a.safeAreaInset?.top ?? 0) + (a.contentSafeAreaInset?.top ?? 0)));
  r.setProperty("--tg-safe-bottom", px(a.safeAreaInset?.bottom));
  r.setProperty("--tg-safe-left", px(a.safeAreaInset?.left));
  r.setProperty("--tg-safe-right", px(a.safeAreaInset?.right));
  if (a.viewportStableHeight) r.setProperty("--tg-vh", `${a.viewportStableHeight}px`);
}

/** colours of the Telegram header follow the app theme */
export function syncTelegramColors(theme: "light" | "dark") {
  const a = app(); if (!a || !inTelegram()) return;
  const bg = theme === "dark" ? "#0D0915" : "#F5F3FA";
  try { a.setHeaderColor?.(bg); a.setBackgroundColor?.(bg); } catch { /* old client */ }
}

let started = false;
export async function initTelegram(): Promise<void> {
  if (started || !inTelegram()) return;
  started = true;
  document.documentElement.classList.add("in-telegram");
  await loadScript();
  const a = app(); if (!a) return;
  try {
    a.ready(); a.expand();
    a.disableVerticalSwipes?.();                       // a swipe down scrolls the page instead of closing the Mini App
    syncSafeArea();
    for (const ev of ["safeAreaChanged", "contentSafeAreaChanged", "viewportChanged"]) a.onEvent?.(ev, syncSafeArea);
    syncTelegramColors(document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light");
  } catch { /* an old Telegram client: the page still works */ }
  // links that leave the app (the website, legal pages) open in Telegram's own way
  document.addEventListener("click", (e) => {
    const link = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!link || e.defaultPrevented) return;
    let u: URL; try { u = new URL(link.href); } catch { return; }
    if (u.origin === window.location.origin || !/^https?:$/.test(u.protocol)) return;
    e.preventDefault();
    openExternal(u.href);
  }, true);
}

/**
 * The raw, SIGNED launch string Telegram gave the Mini App. It is only ever sent to our server (telegram-api), which verifies the
 * signature; nothing in the browser trusts it or reads the user from it. Empty outside Telegram.
 */
export function telegramInitData(): string {
  if (!inTelegram()) return "";
  const fromSdk = app()?.initData;
  if (fromSdk) return fromSdk;
  try { return new URLSearchParams(INITIAL_HASH.replace(/^#/, "")).get("tgWebAppData") ?? ""; } catch { return ""; }
}

/** opens an address outside the Mini App (the system browser) */
export function openExternal(url: string): void {
  const a = app();
  if (inTelegram() && a?.openLink) a.openLink(url); else window.open(url, "_blank", "noopener");
}

/** Telegram's back button mirrors the app: visible on inner screens, goes back (or to the first module) */
export function bindBackButton(visible: boolean, goBack: () => void): () => void {
  const b = app()?.BackButton;
  if (!b || !inTelegram()) return () => {};
  if (visible) { b.show(); b.onClick(goBack); } else b.hide();
  return () => { try { b.offClick(goBack); } catch { /* ignore */ } };
}
