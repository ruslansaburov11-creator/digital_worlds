// The marketing site and the app are different origins, so they cannot share the session. This is only a harmless hint
// ("someone signed in on the app in this browser") in a cookie shared by *.ruslanvale.com, used to show "Кабинет"
// instead of "Войти" on the marketing site. It carries no identity and grants nothing.
const NAME = "ld_in";
const prodHost = () => window.location.hostname.endsWith("ruslanvale.com");

export function setSignedInHint(on: boolean): void {
  try {
    const domain = prodHost() ? "; Domain=.ruslanvale.com; Secure" : "";
    document.cookie = on ? `${NAME}=1; Path=/; Max-Age=31536000; SameSite=Lax${domain}` : `${NAME}=; Path=/; Max-Age=0; SameSite=Lax${domain}`;
  } catch { /* cookies may be blocked */ }
}

export function hasSignedInHint(): boolean {
  try { return document.cookie.split("; ").some((c) => c === `${NAME}=1`); } catch { return false; }
}
