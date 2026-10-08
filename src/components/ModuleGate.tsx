import { useEffect, useState, type ReactNode } from "react";
import { AppShell } from "./AppShell";
import { useAuth } from "../lib/auth";
import { callApi } from "../lib/api";
import { startPurchase } from "../lib/purchase";
import { SALES_ENABLED, SALES_SOON_LABEL } from "../lib/sales";

type Access = "checking" | "yes" | "no";

interface Props {
  /** entitlement module id: TASKS, TODAY, WEEK, FINANCE, ANALYTICS */
  moduleId: string;
  /** the module's own route, used for the sign-in return address */
  route: string;
  /** the product that sells this single module */
  productSlug: string;
  title: string;
  wide?: boolean;
  /** rendered only with access; call `denied()` when the database refuses a read/write (access expired meanwhile) */
  children: (ctx: { denied: () => void }) => ReactNode;
}

/**
 * The same door for every module screen as the first one (HABITS): not signed in -> sign-in that returns here;
 * no entitlement -> a clear message with a purchase button; entitled -> the module. The module's data is protected
 * separately by row-level security, this only decides what the person sees.
 */
export function ModuleGate({ moduleId, route, productSlug, title, wide, children }: Props) {
  const { session, loading } = useAuth();
  const [access, setAccess] = useState<Access>("checking");
  const [error, setError] = useState<string | null>(null);
  const [buying, setBuying] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!session) { window.location.replace(`/login?next=${route}`); return; }
    callApi<{ has_access: boolean }>("user-api", "GET", `/access/${moduleId}`)
      .then((r) => setAccess(r.has_access ? "yes" : "no"))
      .catch((e: Error) => { setError(e.message); setAccess("no"); });
  }, [loading, session, moduleId, route]);

  if (access === "checking") return <AppShell wide={wide}><p className="app-muted">Загружаем…</p></AppShell>;

  if (access === "no") {
    return (
      <AppShell>
        <section className="app-card auth-card">
          <h1>{title}</h1>
          <p className="app-muted">У вас пока нет доступа к этому модулю. Если вы уже оплатили, подождите минуту и обновите страницу. Ваши данные сохраняются и вернутся, когда доступ будет открыт.</p>
          {error && <p className="app-error">{error}</p>}
          <button className="btn btn-primary" disabled={buying || !SALES_ENABLED} onClick={async () => { setBuying(true); const m = await startPurchase(productSlug); if (m) { setError(m); setBuying(false); } }}>
            {!SALES_ENABLED ? SALES_SOON_LABEL : buying ? "Переходим к оплате…" : "Купить доступ"}
          </button>
          <p><a href="/app">В личный кабинет</a></p>
        </section>
      </AppShell>
    );
  }

  return <AppShell wide={wide}>{children({ denied: () => setAccess("no") })}</AppShell>;
}
