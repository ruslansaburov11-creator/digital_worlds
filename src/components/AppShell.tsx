import type { ReactNode } from "react";
import { useAuth } from "../lib/auth";
import { siteConfig } from "../data/siteConfig";
import "../pages/app.css";

const MODULE_LINKS = [
  { href: "/app/habits", label: "Привычки" }, { href: "/app/tasks", label: "Задачи" }, { href: "/app/today", label: "Сегодня" },
  { href: "/app/week", label: "Неделя" }, { href: "/app/finance", label: "Финансы" }, { href: "/app/analytics", label: "Аналитика" },
];

/** Frame of every account page: brand, who is signed in, sign out. Same dark / violet look as the site. */
export function AppShell({ children, wide }: { children: ReactNode; wide?: boolean }) {
  const { session, signOut } = useAuth();
  const path = typeof window === "undefined" ? "" : window.location.pathname.replace(/\/+$/, "");
  const inModule = MODULE_LINKS.some((l) => l.href === path);
  return (
    <div className="app-page">
      <header className="app-header">
        <a href="/" className="app-brand">{siteConfig.name}</a>
        <nav className="app-nav">
          {session && <a href="/app">Кабинет</a>}
          <a href="/#products">Продукты</a>
          <a href={siteConfig.telegramUrl} target="_blank" rel="noopener noreferrer" className="app-feedback">Нашли ошибку?</a>
        </nav>
        <div className="app-user">
          {session ? (
            <>
              <span className="app-email" title={session.user.email ?? ""}>{session.user.email}</span>
              <button className="app-link" onClick={() => signOut().then(() => window.location.assign("/"))}>Выйти</button>
            </>
          ) : (
            <a href="/login" className="app-link">Войти</a>
          )}
        </div>
      </header>
      {session && inModule && (
        <nav className="app-modules" aria-label="Модули">
          {MODULE_LINKS.map((l) => <a key={l.href} href={l.href} className={l.href === path ? "on" : ""} aria-current={l.href === path ? "page" : undefined}>{l.label}</a>)}
        </nav>
      )}
      <main className={`app-main ${wide ? "app-main-wide" : ""}`}>{children}</main>
    </div>
  );
}
