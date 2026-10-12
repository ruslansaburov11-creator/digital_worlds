import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../lib/auth";
import { callApi } from "../../lib/api";
import { startPurchase } from "../../lib/purchase";
import { TELEGRAM_NO_BUY_MESSAGE } from "../../lib/sales";
import { inTelegram } from "../telegram";
import { SALES_ENABLED, SALES_SOON_LABEL } from "../../lib/sales";
import { Link } from "../router";
import { useAccess } from "../access";
import { FULL_PRODUCT, MODULES } from "../meta";
import { Shell } from "../Shell";
import { Skeleton } from "../ui";
import { NotifyCenter } from "../notify/NotifyCenter";
import { InstallPanel } from "../notify/InstallPanel";
import { TelegramPanel } from "../TelegramPanel";
import { signOutApp } from "../notify/logout";
import { takeNext } from "./AuthPage";

interface ProductRow { slug: string; name: string; price: number | string; currency: string; modules: string[] }
const money = (n: number | string, cur = "RUB") => `${Number(n).toLocaleString("ru-RU")} ${cur === "RUB" ? "₽" : cur}`;

/** Account: who is signed in, which modules are open, and (when sales are on) how to get the rest. */
export function AccountPage() {
  const { session, loading, signOut } = useAuth();
  const { has, isOwner } = useAccess();
  const [catalog, setCatalog] = useState<ProductRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  const [pending] = useState<string | null>(() => takeNext());
  const continued = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!session) { window.location.replace("/login?next=/account"); return; }
    let alive = true;
    callApi<{ products: ProductRow[] }>("commerce-api", "GET", "/products").then((p) => alive && setCatalog(p.products)).catch(() => alive && setCatalog([]));
    return () => { alive = false; };
  }, [loading, session]);

  const inTg = inTelegram();
  async function buy(slug: string) {
    setBuying(slug); setError(null);
    const msg = await startPurchase(slug);
    if (msg) { setError(msg); setBuying(null); }
  }

  // a purchase started before signing in / confirming the e-mail continues by itself, exactly once
  useEffect(() => {
    if (continued.current || !pending?.startsWith("buy:") || !has || !catalog) return;
    continued.current = true;
    void buy(pending.slice(4));
  }, [pending, has, catalog]);

  if (loading || !session || !has) return <Shell><Skeleton rows={2} /></Shell>;
  const single = (id: string, product: string) => catalog?.find((p) => p.slug === product && p.modules.length === 1 && p.modules[0] === id);
  const full = catalog?.find((p) => p.slug === FULL_PRODUCT);
  const owned = MODULES.filter((m) => has[m.id]).length;
  const separateSum = MODULES.reduce((n, m) => n + Number(single(m.id, m.product)?.price ?? 0), 0);

  return (
    <Shell>
      <div className="dashboard-content">
        <section className="panel tk-header-panel">
          <div className="tk-header-text">
            <div className="tk-title">АККАУНТ</div>
            <div className="tk-subtitle">{session.user.email}</div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {isOwner && <Link to="/admin" className="btn-secondary link-btn" style={{ marginTop: 0 }}>Админка</Link>}
            <button className="btn-secondary" type="button" onClick={() => signOutApp(signOut)}>Выйти</button>
          </div>
        </section>

        <NotifyCenter />
        <InstallPanel />
        <TelegramPanel />

        {!SALES_ENABLED && <section className="panel note-panel">Beta-тест. Продажи откроются совсем скоро.</section>}
        {buying && <section className="panel note-panel" role="status">Переходим к оплате…</section>}
        {inTg && owned < MODULES.length && <section className="panel note-panel" role="note">{TELEGRAM_NO_BUY_MESSAGE}</section>}
        {error && <section className="panel note-panel form-error" role="alert">{error}</section>}

        {owned === MODULES.length ? (
          <section className="panel note-panel">У вас открыт полный доступ ко всем {MODULES.length} модулям.</section>
        ) : full && (
          <section className="panel acc-full">
            <div>
              <div className="acc-full-title">Все {MODULES.length} модулей — {money(full.price, full.currency)}</div>
              {separateSum > Number(full.price) && <div className="tk-subtitle">Вместо {money(separateSum)} по отдельности: выгода {money(separateSum - Number(full.price))}.</div>}
            </div>
            {!inTg && (
              <button className="btn-primary" type="button" disabled={buying !== null || !SALES_ENABLED} onClick={() => buy(full.slug)}>
                {!SALES_ENABLED ? SALES_SOON_LABEL : buying === full.slug ? "Переходим к оплате…" : owned > 0 ? "Докупить всё" : "Купить всё"}
              </button>
            )}
          </section>
        )}

        <section className="acc-grid">
          {MODULES.map((m) => {
            const product = single(m.id, m.product);
            const open = has[m.id] === true;
            return (
              <div key={m.id} className={`panel acc-module${open ? " acc-open" : ""}`}>
                <div className="acc-module-head"><span className="acc-module-icon">{m.icon}</span><span className="acc-module-title">{m.title}</span></div>
                <div className="tk-subtitle">{m.description}</div>
                {open ? <Link to={m.route} className="btn-primary link-btn">Открыть</Link>
                  : inTg ? <span className="acc-soon">Недоступно в Telegram</span>
                  : product ? (
                    <button className="btn-secondary" type="button" disabled={buying !== null || !SALES_ENABLED} onClick={() => buy(product.slug)}>
                      {!SALES_ENABLED ? SALES_SOON_LABEL : buying === product.slug ? "Переходим к оплате…" : `Купить · ${money(product.price, product.currency)}`}
                    </button>
                  ) : <span className="acc-soon">Скоро</span>}
              </div>
            );
          })}
        </section>
      </div>
    </Shell>
  );
}
