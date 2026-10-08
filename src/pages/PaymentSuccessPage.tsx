import { useEffect, useState } from "react";
import { AppShell } from "../components/AppShell";
import { useAuth } from "../lib/auth";
import { callApi, ApiError } from "../lib/api";
import { forgetCheckoutKey } from "../lib/purchase";
import { MODULE_ROUTES } from "./AppPage";

type State = "waiting" | "paid" | "slow" | "error";
interface Order { status: string; product: { slug: string; name: string; modules: string[] } | null }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MODULE_NAMES: Record<string, string> = { HABITS: "Привычки", TASKS: "Задачи", TODAY: "Сегодня", WEEK: "Неделя", FINANCE: "Финансы", ANALYTICS: "Аналитика" };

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
    if (!session) { window.location.replace(`/login?next=${encodeURIComponent("/app")}`); return; }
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
  // a single module opens that module when its application exists, otherwise (and for the full set) the cabinet
  const openHref = !isFull && modules.length === 1 && MODULE_ROUTES[modules[0]] ? MODULE_ROUTES[modules[0]] : "/app";

  return (
    <AppShell>
      <section className="app-card auth-card">
        {state === "waiting" && (<><h1>Подтверждаем оплату…</h1><p className="app-muted">Обычно это занимает несколько секунд. Не закрывайте страницу.</p><div className="app-spinner" aria-hidden /></>)}
        {state === "paid" && (
          <>
            <h1>Оплата подтверждена 🎉</h1>
            {product && <p><b>Вы купили: {product.name}</b></p>}
            <p className="app-muted">
              {isFull
                ? `Полный доступ открыт: все ${modules.length} модулей (${modules.map((m) => MODULE_NAMES[m] ?? m).join(", ")}).`
                : modules.length === 1
                  ? `Доступ к модулю «${MODULE_NAMES[modules[0]] ?? modules[0]}» открыт.`
                  : "Доступ открыт."}
            </p>
            <a className="btn btn-primary" href={openHref}>Открыть Life Dashboard</a>
          </>
        )}
        {state === "slow" && (<><h1>Оплата ещё обрабатывается</h1><p className="app-muted">Банк иногда подтверждает платёж с задержкой. Доступ появится в личном кабинете автоматически, обычно в течение нескольких минут. Если оплата прошла, а доступа нет в течение часа, напишите нам.</p><a className="btn btn-primary" href="/app">В личный кабинет</a></>)}
        {state === "error" && (<><h1>Заказ не найден</h1><p className="app-muted">Откройте личный кабинет и проверьте доступ.</p><a className="btn btn-primary" href="/app">В личный кабинет</a></>)}
      </section>
    </AppShell>
  );
}
