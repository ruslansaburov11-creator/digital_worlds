import { useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../lib/auth";
import { startPurchase } from "../lib/purchase";
import { SALES_ENABLED, SALES_SOON_LABEL, TELEGRAM_LOCKED_MESSAGE } from "../lib/sales";
import { inTelegram } from "./telegram";
import { Link, useNav } from "./router";
import { useAccess } from "./access";
import { Shell } from "./Shell";
import { META_BY_ID } from "./meta";
import { Skeleton, useToast } from "./ui";

/**
 * The door of every module screen: not signed in -> sign-in that returns here; no entitlement -> the original
 * "locked module" panel; entitled -> the module. The data itself is protected separately by row-level security;
 * `denied()` lets a screen report that the database refused (access ended meanwhile).
 */
export function ModulePage({ id, children }: { id: string; children: (ctx: { denied: () => void }) => ReactNode }) {
  const { session, loading } = useAuth();
  const { path } = useNav();
  const { has, refresh } = useAccess();
  const [revoked, setRevoked] = useState(false);

  useEffect(() => {
    if (!loading && !session) window.location.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [loading, session, path]);

  if (loading || !session || has === null) return <Shell plain={!session}><Skeleton /></Shell>;
  const allowed = has[id] === true && !revoked;
  return <Shell>{allowed ? children({ denied: () => { setRevoked(true); refresh(); } }) : <Locked id={id} />}</Shell>;
}

function Locked({ id }: { id: string }) {
  const meta = META_BY_ID[id];
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (inTelegram()) {
    // inside Telegram: a plain locked state, no price, no "buy", no way around it; one neutral button to the info screen
    return (
      <section className="panel app-locked-panel">
        <div className="app-locked-icon">🔒</div>
        <div className="app-locked-title">{meta.title}</div>
        <div className="app-locked-description">{TELEGRAM_LOCKED_MESSAGE}</div>
        <div className="modal-actions app-locked-actions"><Link to="/about" className="btn-secondary link-btn">О Life Dashboard</Link></div>
      </section>
    );
  }
  return (
    <section className="panel app-locked-panel">
      <div className="app-locked-icon">🔒</div>
      <div className="app-locked-title">{meta.title}</div>
      <div className="app-locked-headline">{meta.title} — модуль недоступен</div>
      <div className="app-locked-description">{meta.description} Если вы уже оплатили, подождите минуту и обновите страницу. Ваши данные сохраняются и вернутся, когда доступ откроется.</div>
      <div className="app-locked-benefits-label">Что входит:</div>
      <ul className="app-locked-benefits">{meta.benefits.map((b) => <li key={b}>{b}</li>)}</ul>
      <div className="modal-actions app-locked-actions">
        <button className="btn-primary" type="button" disabled={busy || !SALES_ENABLED} onClick={async () => { setBusy(true); const m = await startPurchase(meta.product); if (m) { toast(m, true); setBusy(false); } }}>
          {!SALES_ENABLED ? SALES_SOON_LABEL : busy ? "Переходим к оплате…" : "Открыть доступ"}
        </button>
      </div>
    </section>
  );
}
