// "Buy" button: sign in if needed, ask the server for a signed Prodamus payment link and go there.
// The browser only says WHICH product (its slug) and sends an idempotency key; the price, the buyer and the order
// come from the server. Paying does not unlock anything by itself: access appears only when Prodamus' signed
// notification reaches the server (the success page just waits for that).
import { callApi, ApiError } from "./api";
import { supabase } from "./supabase";
import { SALES_ENABLED, SALES_SOON_MESSAGE } from "./sales";

interface CheckoutResponse {
  order_id: string;
  checkout_url: string;
  status: string;
}

const keyFor = (slug: string) => `dw_checkout_key_${slug}`;

function checkoutKey(slug: string): string {
  try {
    const stored = localStorage.getItem(keyFor(slug));
    if (stored) return stored;
    const fresh = `web-${slug}-${crypto.randomUUID()}`;
    localStorage.setItem(keyFor(slug), fresh);
    return fresh;
  } catch {
    return `web-${slug}-${crypto.randomUUID()}`;
  }
}

export function forgetCheckoutKey(slug: string): void {
  try {
    localStorage.removeItem(keyFor(slug));
  } catch {
    /* ignore */
  }
}

/** Returns an error message to show, or null when the browser is being redirected. */
export async function startPurchase(slug: string): Promise<string | null> {
  if (!SALES_ENABLED) return SALES_SOON_MESSAGE;   // Public Beta: no path from the site to the payment
  if (!supabase) return "Покупка временно недоступна.";
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    window.location.assign(`/register?next=${encodeURIComponent(`buy:${slug}`)}`);
    return null;
  }
  try {
    const res = await callApi<CheckoutResponse>("commerce-api", "POST", "/checkout", {
      product: slug,
      idempotency_key: checkoutKey(slug),
    });
    window.location.assign(res.checkout_url);
    return null;
  } catch (e) {
    if (e instanceof ApiError) {
      if (e.status === 409) {
        forgetCheckoutKey(slug);
        return "У вас уже есть доступ к этому продукту. Откройте личный кабинет.";
      }
      if (e.status === 503) return "Оплата временно недоступна. Попробуйте позже.";
      if (e.status === 404) return "Этот продукт сейчас недоступен.";
      return e.message;
    }
    return "Не получилось открыть оплату. Попробуйте ещё раз.";
  }
}
