// Two faces of one codebase: ruslanvale.com (the 3D marketing site) and app.ruslanvale.com (Life Dashboard, the original
// Habit Flow interface). They are different origins on purpose: separate sessions, separate CSS, no shared look.
const APP_ORIGIN_PROD = "https://app.ruslanvale.com";
const SITE_ORIGIN_PROD = "https://ruslanvale.com";

const host = () => (typeof window === "undefined" ? "" : window.location.hostname.toLowerCase());
const isLocal = (h: string) => h === "localhost" || h === "127.0.0.1" || h.endsWith(".localhost");
const isProdSite = (h: string) => h === "ruslanvale.com" || h === "www.ruslanvale.com" || h === "app.ruslanvale.com";

/** other hosts (Vercel previews): the app face is switched on with ?surface=app and remembered for the tab */
function previewApp(): boolean {
  try {
    const q = new URL(window.location.href).searchParams.get("surface");
    if (q === "app") sessionStorage.setItem("dw_surface", "app");
    if (q === "site") sessionStorage.removeItem("dw_surface");
    return sessionStorage.getItem("dw_surface") === "app";
  } catch {
    return false;
  }
}

export function isAppSurface(): boolean {
  const h = host();
  if (h.startsWith("app.")) return true;
  if (isProdSite(h)) return false;
  return previewApp();
}

function origin(face: "app" | "site"): string {
  const { protocol, port, hostname } = window.location;
  const h = hostname.toLowerCase();
  if (isProdSite(h)) return face === "app" ? APP_ORIGIN_PROD : SITE_ORIGIN_PROD;
  if (isLocal(h)) {
    const p = port ? `:${port}` : "";
    return face === "app" ? `${protocol}//app.localhost${p}` : `${protocol}//localhost${p}`;
  }
  return window.location.origin; // preview host: one origin for both, the face follows ?surface=
}

/** absolute address inside the app (app.ruslanvale.com) */
export function appUrl(path = "/"): string {
  const o = origin("app");
  const sameOrigin = o === window.location.origin && !isAppSurface() && !isLocal(host()) && !isProdSite(host());
  return sameOrigin ? `${o}${path}${path.includes("?") ? "&" : "?"}surface=app` : `${o}${path}`;
}

/** absolute address on the marketing site (ruslanvale.com) */
export function siteUrl(path = "/"): string {
  const o = origin("site");
  const sameOrigin = o === window.location.origin && isAppSurface() && !isLocal(host()) && !isProdSite(host());
  return sameOrigin ? `${o}${path}${path.includes("?") ? "&" : "?"}surface=site` : `${o}${path}`;
}
