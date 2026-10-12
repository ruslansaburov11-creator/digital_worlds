import { supabase } from "../../lib/supabase";
import { inTelegram } from "../telegram";

// Web Push in the browser: capability detection (honest about iOS), service worker, permission, subscription.
// Nothing here asks for the browser permission by itself: enablePush() is called only from a button the user pressed.

export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined) ?? "";

export type PushSupport =
  | { state: "ok" }
  | { state: "needs-install" }          // iPhone / iPad Safari: web push exists only for a site added to the Home Screen (iOS 16.4+)
  | { state: "unsupported"; reason: string };

const ua = () => navigator.userAgent;
export const isIOS = () => /iPad|iPhone|iPod/.test(ua()) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () => (window.matchMedia?.("(display-mode: standalone)").matches ?? false) || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (inTelegram()) return { state: "unsupported", reason: "Внутри Telegram push-уведомления недоступны. Откройте Life Dashboard в браузере или установите его на телефон: уведомления будут приходить оттуда." };
  if (!VAPID_PUBLIC_KEY) return { state: "unsupported", reason: "Уведомления пока не настроены на сервере." };
  if (!("serviceWorker" in navigator)) return isIOS() && !isStandalone() ? { state: "needs-install" } : { state: "unsupported", reason: "Этот браузер не умеет получать уведомления." };
  if (isIOS() && !isStandalone()) return { state: "needs-install" };
  if (!("PushManager" in window) || !("Notification" in window)) return { state: "unsupported", reason: "Этот браузер не поддерживает push-уведомления." };
  return { state: "ok" };
}

export function permission(): NotificationPermission | "unsupported" {
  return "Notification" in window ? Notification.permission : "unsupported";
}

/** registered at start-up (not at the permission step) so that a new service worker version is picked up on every visit */
export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    void reg.update().catch(() => {});
    return reg;
  } catch {
    return null;
  }
}

function keyBytes(b64u: string): Uint8Array<ArrayBuffer> {
  const s = atob((b64u + "=".repeat((4 - (b64u.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
const toB64u = (buf: ArrayBuffer | null) => {
  if (!buf) return "";
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

/** is THIS browser subscribed AND known to the server for the signed-in user? (a browser shared by two accounts is never mixed up) */
export async function deviceStatus(): Promise<{ subscribed: boolean }> {
  if (!supabase || pushSupport().state !== "ok" || permission() !== "granted") return { subscribed: false };
  const sub = await currentSubscription();
  if (!sub) return { subscribed: false };
  const { data } = await supabase.from("push_subscriptions").select("subscription_id").eq("endpoint", sub.endpoint).limit(1);
  return { subscribed: !!data && data.length > 0 };
}

export type EnableResult = "ok" | "denied" | "dismissed" | "unsupported" | "failed";

/** Called from the user's click only. Asks the permission, subscribes this browser and stores the subscription for the user. */
export async function enablePush(): Promise<EnableResult> {
  if (!supabase || pushSupport().state !== "ok") return "unsupported";
  try {
    const perm = await Notification.requestPermission();
    if (perm === "denied") return "denied";
    if (perm !== "granted") return "dismissed";
    const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await registerServiceWorker());
    if (!reg) return "failed";
    await navigator.serviceWorker.ready;
    // a subscription that exists but is not ours (left by another account on this browser) is replaced, never reused
    let sub = await reg.pushManager.getSubscription();
    if (sub) {
      const { data } = await supabase.from("push_subscriptions").select("subscription_id").eq("endpoint", sub.endpoint).limit(1);
      if (!data || data.length === 0) { await sub.unsubscribe(); sub = null; }
    }
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) });
    const json = sub.toJSON();
    const p256dh = json.keys?.p256dh ?? toB64u(sub.getKey("p256dh"));
    const auth = json.keys?.auth ?? toB64u(sub.getKey("auth"));
    const { error } = await supabase.from("push_subscriptions").upsert(
      { endpoint: sub.endpoint, p256dh, auth, user_agent: ua().slice(0, 300) },
      { onConflict: "user_id,endpoint", ignoreDuplicates: true },
    );
    if (error) return "failed";
    return "ok";
  } catch {
    return "failed";
  }
}

/** turns notifications off on this device: the server forgets it and the browser unsubscribes */
export async function disablePush(): Promise<void> {
  if (!("serviceWorker" in navigator)) return;
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    if (supabase) await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
    await sub.unsubscribe();
  } catch { /* best effort */ }
}
