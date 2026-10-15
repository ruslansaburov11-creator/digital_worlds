import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "../lib/auth";
import { startPurchase } from "../lib/purchase";
import { inTelegram } from "./telegram";
import { SALES_ENABLED, SALES_SOON_LABEL, TELEGRAM_LOCKED_MESSAGE } from "../lib/sales";
import { siteConfig } from "../data/siteConfig";
import { siteUrl } from "../lib/surface";
import { Link, useNav } from "./router";
import { useAccess } from "./access";
import { META_BY_ID, MODULES } from "./meta";
import { useTheme } from "./theme";
import { Modal, useToast } from "./ui";
import { NotifyPrompt } from "./notify/NotifyPrompt";
import { signOutApp } from "./notify/logout";

const LockedCtx = createContext<(id: string) => void>(() => {});
/** opens the original "locked module" modal (used by the cards of TODAY / WEEK for a module the person has not got) */
export const useOpenLocked = () => useContext(LockedCtx);

const SettingsCtx = createContext<(fn: (() => void) | null) => void>(() => {});
/** a screen can ask the header for the ⚙️ button (HABITS: deleted habits); it is removed again when the screen goes away */
export function useHeaderSettings(fn: () => void) {
  const set = useContext(SettingsCtx);
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => { set(() => ref.current()); return () => set(null); }, [set]);
}

/** The original Habit Flow header + nav (with 🔒 on modules the person has not got) and the locked-module modal. */
export function Shell({ children, plain }: { children: ReactNode; plain?: boolean }) {
  const [onSettings, setOnSettings] = useState<(() => void) | null>(null);
  const registerSettings = useCallback((fn: (() => void) | null) => setOnSettings(() => fn), []);
  const { session, signOut } = useAuth();
  const { path } = useNav();
  const { has, isOwner } = useAccess();
  const [theme, toggleTheme] = useTheme();
  const [locked, setLocked] = useState<string | null>(null);

  return (
    <>
      <header className="app-header">
        {/* inside Telegram the logo stays in the Mini App (the marketing site, where products are sold, is not linked from there) */}
        <a href={inTelegram() ? "/tg" : siteUrl("/")} className="brand" aria-label={inTelegram() ? "Life Dashboard" : "Life Dashboard — на сайт ruslanvale.com"} title={inTelegram() ? "Life Dashboard" : "На сайт ruslanvale.com"}>
          <span className="brand-mark">◆</span>
          <span className="brand-name">HABIT FLOW</span>
          <span className="brand-sub">LIFE DASHBOARD</span>
        </a>
        {session && !plain ? (
          <nav className="main-nav" aria-label="Модули">
            {MODULES.map((m) => {
              const granted = has === null ? true : has[m.id] === true;
              const active = path === m.route;
              return (
                <Link
                  key={m.id}
                  to={m.route}
                  className={`nav-item${active ? " active" : ""}${granted ? "" : " nav-locked"}`}
                  title={granted ? undefined : "Открыть модуль"}
                  aria-current={active ? "page" : undefined}
                  onClick={(e) => { if (!granted) { e.preventDefault(); setLocked(m.id); } }}
                >
                  {granted ? "" : "🔒 "}{m.title}
                </Link>
              );
            })}
            {isOwner && <Link to="/admin" className={`nav-item${path === "/admin" ? " active" : ""}`}>Админ</Link>}
          </nav>
        ) : <div className="main-nav" />}
        <div className="header-right">
          <a href={siteUrl("/")} className="hdr-link hdr-site">На сайт</a>
          <button className="icon-btn" type="button" title={theme === "light" ? "Тёмная тема" : "Светлая тема"} aria-label="Сменить тему" onClick={toggleTheme}>{theme === "light" ? "☀️" : "🌙"}</button>
          {onSettings && <button className="icon-btn" type="button" title="Настройки" aria-label="Настройки" onClick={onSettings}>⚙️</button>}
          {session ? (
            <>
              <Link to="/account" className="icon-btn" title={session.user.email ?? "Аккаунт"} aria-label="Аккаунт">👤</Link>
              <button className="hdr-link" type="button" onClick={() => signOutApp(signOut)}>Выйти</button>
            </>
          ) : <Link to="/login" className="hdr-link">Войти</Link>}
        </div>
      </header>
      <LockedCtx.Provider value={setLocked}><SettingsCtx.Provider value={registerSettings}><main className="dashboard">{session && !plain && path !== "/account" && <NotifyPrompt />}{children}</main></SettingsCtx.Provider></LockedCtx.Provider>
      {session && !plain && (
        <nav className="mobile-tabs" aria-label="Модули">
          {MODULES.map((m) => {
            const granted = has === null ? true : has[m.id] === true;
            const active = path === m.route;
            return (
              <Link key={m.id} to={m.route} className={`${active ? "active" : ""}${granted ? "" : " nav-locked"}`} aria-current={active ? "page" : undefined}
                onClick={(e) => { if (!granted) { e.preventDefault(); setLocked(m.id); } }}>
                <span className="mt-ic" aria-hidden="true">{granted ? m.icon : "🔒"}</span>
                <span>{m.title}</span>
              </Link>
            );
          })}
        </nav>
      )}
      <footer className="app-foot">
        <span className="app-foot-legal">
          {!inTelegram() && <a href={siteUrl("/")}>ruslanvale.com</a>}
          <a href={siteUrl("/legal/offer")} target="_blank" rel="noopener noreferrer">Публичная оферта</a>
          <a href={siteUrl("/legal/privacy")} target="_blank" rel="noopener noreferrer">Политика конфиденциальности</a>
          <a href={siteUrl("/legal/consent")} target="_blank" rel="noopener noreferrer">Согласие на обработку данных</a>
        </span>
        <a href={siteConfig.telegramUrl} target="_blank" rel="noopener noreferrer">Нашли ошибку? Напишите в Telegram</a>
      </footer>
      {locked && <LockedModal id={locked} onClose={() => setLocked(null)} />}
    </>
  );
}

function LockedModal({ id, onClose }: { id: string; onClose(): void }) {
  const meta = META_BY_ID[id];
  const toast = useToast();
  const { go } = useNav();
  const [busy, setBusy] = useState(false);
  if (!meta) return null;
  async function open() {
    setBusy(true);
    const m = await startPurchase(meta.product);
    if (m) { toast(m, true); setBusy(false); }
  }
  if (inTelegram()) {
    // inside Telegram: a plain locked state, no price, no "buy"; one neutral way to the info screen
    return (
      <Modal
        onClose={onClose}
        actions={
          <>
            <button className="btn-secondary" type="button" onClick={onClose}>Закрыть</button>
            <button className="btn-secondary" type="button" onClick={() => { onClose(); go("/about"); }}>О Life Dashboard</button>
          </>
        }
      >
        <div className="app-locked-icon">🔒</div>
        <div className="app-locked-title">{meta.title}</div>
        <div className="app-locked-description">{TELEGRAM_LOCKED_MESSAGE}</div>
      </Modal>
    );
  }
  return (
    <Modal
      onClose={onClose}
      actions={
        <>
          <button className="btn-secondary" type="button" onClick={onClose}>Закрыть</button>
          <button className="btn-primary" type="button" disabled={busy || !SALES_ENABLED} onClick={open}>{!SALES_ENABLED ? SALES_SOON_LABEL : busy ? "Переходим к оплате…" : "Открыть доступ"}</button>
        </>
      }
    >
      <div className="app-locked-icon">🔒</div>
      <div className="app-locked-title">{meta.title}</div>
      <div className="app-locked-headline">{meta.title} — модуль недоступен</div>
      <div className="app-locked-description">{meta.description}</div>
      <div className="app-locked-benefits-label">Что входит:</div>
      <ul className="app-locked-benefits">{meta.benefits.map((b) => <li key={b}>{b}</li>)}</ul>
    </Modal>
  );
}
