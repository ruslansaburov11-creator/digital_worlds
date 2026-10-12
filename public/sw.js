/* Life Dashboard service worker: Web Push only (no offline caching, nothing is stored). */
const VERSION = "2026-10-12-1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data ? event.data.text() : "" }; }
  const title = typeof data.title === "string" && data.title ? data.title : "Life Dashboard";
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof data.body === "string" ? data.body : "",
    tag: typeof data.tag === "string" ? data.tag : undefined,   // the same notification never shows twice
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-96.png",
    lang: "ru",
    data: { url: typeof data.url === "string" ? data.url : "/" },
  }));
});

// A tap opens exactly the screen the notification is about (deep link), on this origin only.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let target = "/";
  try {
    const u = new URL((event.notification.data && event.notification.data.url) || "/", self.location.origin);
    if (u.origin === self.location.origin) target = u.pathname + u.search;
  } catch { /* keep "/" */ }
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin === self.location.origin && "focus" in w) {
        try { await w.navigate(target); } catch { /* navigate may be refused: fall through to focus */ }
        return w.focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});

self.addEventListener("message", (event) => {
  if (event.data === "version") event.source && event.source.postMessage({ version: VERSION });
});
