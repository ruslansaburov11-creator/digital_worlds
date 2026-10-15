import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../lib/auth";
import { callApi, ApiError } from "../../lib/api";
import { forgetCheckoutKey, startPurchase } from "../../lib/purchase";
import { Link } from "../router";
import { inTelegram } from "../telegram";
import { TELEGRAM_LOCKED_MESSAGE } from "../../lib/sales";
import { MODULES } from "../meta";
import { Shell } from "../Shell";
import { Skeleton } from "../ui";

const TITLE: Record<string, string> = Object.fromEntries(MODULES.map((m) => [m.id, m.title]));
const ROUTE: Record<string, string> = Object.fromEntries(MODULES.map((m) => [m.id, m.route]));

/** /buy/<slug>: the hand-over from the marketing site. Sign in (if needed) and go to the signed Prodamus link. */
export function BuyPage({ slug }: { slug: string }) {
  const { loading } = useAuth();
  const [message, setMessage] = useState<string | null>(null);
  const started = useRef(false);
  const inTg = inTelegram();
  useEffect(() => {
    if (inTg || loading || started.current) return;   // inside Telegram this page never starts a purchase
    started.current = true;
    startPurchase(slug).then((m) => m && setMessage(m));
  }, [loading, slug, inTg]);
  if (inTg) {
    return (
      <Shell plain>
        <div className="auth-wrap">
          <section className="panel auth-card">
            <div className="tk-title">LIFE DASHBOARD</div>
            <p className="muted-text">{TELEGRAM_LOCKED_MESSAGE}</p>
            <Link to="/about" className="btn-secondary link-btn">О Life Dashboard</Link>
          </section>
        </div>
      </Shell>
    );
  }
  return (
    <Shell plain>
      <div className="auth-wrap">
        <section className="panel auth-card">
          <div className="tk-title">{message ? "ОПЛАТА" : "ПЕРЕХОДИМ К ОПЛАТЕ…"}</div>
          {message ? <><p className="form-error">{message}</p><Link to="/habits" className="btn-secondary link-btn">В Life Dashboard</Link></> : <p className="muted-text">Одну секунду, открываем защищённую страницу оплаты.</p>}
        </section>
      </div>
    </Shell>
  );
}

type State = "waiting" | "paid" | "slow" | "error";
interface Order { status: string; product: { slug: string; name: string; modules: string[] } | null }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where the buyer lands after paying. This page does NOT grant anything: it only asks the server for the order status
 * (PENDING until Prodamus' signed notification arrives, then PAID) and shows what was bought.
 */
export function PaymentSuccessPage() {
  const { session, loading } = useAuth();
  const orderId = new URLSearchParams(window.location.search).get("order") ?? "";
  const [state, setState] = useState<State>("waiting");
  const [order, setOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!session) { window.location.replace(`/login?next=${encodeURIComponent("/habits")}`); return; }
    if (!UUID.test(orderId)) { setState("slow"); return; }
    let alive = true;
    let tries = 0;
    let timer = 0;
    const tick = async () => {
      tries++;
      try {
        const o = await callApi<Order>("commerce-api", "GET", `/orders/${orderId}`);
        if (!alive) return;
        setOrder(o);
        if (o.status === "PAID") { if (o.product) forgetCheckoutKey(o.product.slug); setState("paid"); return; }
      } catch (e) {
        if (!alive) return;
        if (e instanceof ApiError && e.status === 404) { setState("error"); return; }
      }
      if (tries >= 40) { setState("slow"); return; }
      timer = window.setTimeout(tick, 3000);
    };
    timer = window.setTimeout(tick, 0);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [loading, session, orderId]);

  const product = order?.product ?? null;
  const modules = product?.modules ?? [];
  const isFull = modules.length > 1;
  const openHref = !isFull && modules.length === 1 && ROUTE[modules[0]] ? ROUTE[modules[0]] : "/habits";

  if (loading) return <Shell plain><Skeleton /></Shell>;
  return (
    <Shell plain>
      <div className="auth-wrap">
        <section className="panel auth-card">
          {state === "waiting" && (<><div className="tk-title">ПОДТВЕРЖДАЕМ ОПЛАТУ…</div><p className="muted-text">Обычно это занимает несколько секунд. Не закрывайте страницу.</p><div className="ld-spinner" aria-hidden /></>)}
          {state === "paid" && (
            <>
              <div className="tk-title">ОПЛАТА ПОДТВЕРЖДЕНА 🎉</div>
              {product && <p><b>Вы купили: {product.name}</b></p>}
              <p className="muted-text">
                {isFull
                  ? `Полный доступ открыт: все ${modules.length} модулей (${modules.map((m) => TITLE[m] ?? m).join(", ")}).`
                  : modules.length === 1 ? `Доступ к модулю «${TITLE[modules[0]] ?? modules[0]}» открыт.` : "Доступ открыт."}
              </p>
              <a className="btn-primary link-btn" href={openHref}>Открыть Life Dashboard</a>
            </>
          )}
          {state === "slow" && (<><div className="tk-title">ОПЛАТА ЕЩЁ ОБРАБАТЫВАЕТСЯ</div><p className="muted-text">Банк иногда подтверждает платёж с задержкой. Доступ появится в Life Dashboard автоматически, обычно в течение нескольких минут. Если оплата прошла, а доступа нет в течение часа, напишите нам.</p><a className="btn-primary link-btn" href="/habits">Открыть Life Dashboard</a></>)}
          {state === "error" && (<><div className="tk-title">ЗАКАЗ НЕ НАЙДЕН</div><p className="muted-text">Откройте Life Dashboard и проверьте доступ в разделе «Аккаунт».</p><a className="btn-primary link-btn" href="/account">Аккаунт</a></>)}
        </section>
      </div>
    </Shell>
  );
}
