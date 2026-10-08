import { useEffect, useRef, useState } from "react";
import { AppShell } from "../components/AppShell";
import { useAuth } from "../lib/auth";
import { callApi } from "../lib/api";
import { startPurchase } from "../lib/purchase";
import { SALES_ENABLED, SALES_SOON_LABEL } from "../lib/sales";
import { takeNext } from "./AuthPage";

interface ModuleRow { module_id: string; name: string; sort_order: number; has_access: boolean }
interface ProductRow { slug: string; name: string; price: number | string; currency: string; modules: string[] }

/** The screen of every module (all six exist). */
export const MODULE_ROUTES: Record<string, string> = { HABITS: "/app/habits", TASKS: "/app/tasks", TODAY: "/app/today", WEEK: "/app/week", FINANCE: "/app/finance", ANALYTICS: "/app/analytics" };

const FULL_SLUG = "full-life-dashboard";
/** which product sells which single module (explicit, so a stray catalogue entry can never be picked by accident) */
const MODULE_PRODUCT: Record<string, string> = {
  HABITS: "habit-tracker", TASKS: "task-tracker", TODAY: "today", WEEK: "weekly-planner", FINANCE: "finance-tracker", ANALYTICS: "analytics",
};
const money = (n: number | string, cur = "RUB") => `${Number(n).toLocaleString("ru-RU")} ${cur === "RUB" ? "₽" : cur}`;

export function AppPage() {
  const { session, loading } = useAuth();
  const [modules, setModules] = useState<ModuleRow[] | null>(null);
  const [catalog, setCatalog] = useState<ProductRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [buying, setBuying] = useState<string | null>(null);
  // a purchase started before signing in / confirming the e-mail continues by itself, exactly once
  const [pending] = useState<string | null>(() => (typeof window === "undefined" ? null : takeNext()));
  const continued = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!session) { window.location.replace("/login?next=/app"); return; }
    let alive = true;
    Promise.all([
      callApi<{ modules: ModuleRow[] }>("user-api", "GET", "/modules"),
      callApi<{ products: ProductRow[] }>("commerce-api", "GET", "/products").catch(() => ({ products: [] as ProductRow[] })),
    ])
      .then(([m, p]) => { if (alive) { setModules(m.modules); setCatalog(p.products); } })
      .catch((e: Error) => alive && setError(e.message));
    return () => { alive = false; };
  }, [loading, session]);

  async function buy(slug: string) {
    setBuying(slug);
    setError(null);
    const msg = await startPurchase(slug);
    if (msg) { setError(msg); setBuying(null); }
  }

  useEffect(() => {
    if (continued.current || !pending?.startsWith("buy:") || !modules || !catalog) return;
    continued.current = true;
    void buy(pending.slice(4));
  }, [pending, modules, catalog]);

  const single = (moduleId: string) => catalog?.find((p) => p.slug === MODULE_PRODUCT[moduleId] && p.modules.length === 1 && p.modules[0] === moduleId);
  const full = catalog?.find((p) => p.slug === FULL_SLUG);
  const owned = modules?.filter((m) => m.has_access).length ?? 0;
  const separateSum = modules ? modules.reduce((n, m) => n + Number(single(m.module_id)?.price ?? 0), 0) : 0;
  const allOwned = !!modules && owned === modules.length;

  return (
    <AppShell>
      <h1>Life Dashboard</h1>
      {!SALES_ENABLED && <p className="beta-note">Beta-тест. Продажи откроются совсем скоро.</p>}
      {buying && <p className="app-muted" role="status">Переходим к оплате…</p>}
      {error && <p className="app-error" role="alert">{error}</p>}
      {!modules && !error && <p className="app-muted">Загружаем…</p>}

      {modules && allOwned && <section className="app-card app-note"><p>У вас открыт полный доступ ко всем {modules.length} модулям.</p></section>}
      {modules && !allOwned && full && (
        <section className="app-card app-note">
          <div>
            <h2>Все {modules.length} модулей — {money(full.price, full.currency)}</h2>
            {separateSum > Number(full.price) && <p className="app-muted">Вместо {money(separateSum)} по отдельности: выгода {money(separateSum - Number(full.price))}.</p>}
          </div>
          <button className="btn btn-primary" disabled={buying !== null || !SALES_ENABLED} onClick={() => buy(full.slug)}>
            {!SALES_ENABLED ? SALES_SOON_LABEL : buying === full.slug ? "Переходим к оплате…" : owned > 0 ? "Докупить всё" : "Купить всё"}
          </button>
        </section>
      )}

      <div className="app-grid">
        {modules?.map((m) => {
          const route = MODULE_ROUTES[m.module_id] ?? `/app/${m.module_id.toLowerCase()}`;
          const product = single(m.module_id);
          return (
            <section key={m.module_id} className={`app-card module-card ${m.has_access ? "owned" : ""}`}>
              <h2>{m.name}</h2>
              {m.has_access ? (
                <a className="btn btn-primary" href={route}>Открыть</a>
              ) : product ? (
                <>
                  <p className="app-muted">Доступно сразу после оплаты.</p>
                  <button className="btn btn-primary" disabled={buying !== null || !SALES_ENABLED} onClick={() => buy(product.slug)}>
                    {!SALES_ENABLED ? SALES_SOON_LABEL : buying === product.slug ? "Переходим к оплате…" : `Купить · ${money(product.price, product.currency)}`}
                  </button>
                </>
              ) : (
                <span className="soon-pill">Скоро</span>
              )}
            </section>
          );
        })}
      </div>
    </AppShell>
  );
}
