// First-touch attribution: remembers where a visitor came from (UTM / source / referral code) the FIRST time and keeps it
// until they sign up; the server stores it once on the profile. Best effort: storage may be unavailable.
const KEY = "dw_first_touch";

export interface Attribution {
  source?: string;
  campaign?: string;
  content?: string;
  ref?: string;
}

export function captureFirstTouch(): void {
  try {
    if (localStorage.getItem(KEY)) return;
    const q = new URL(window.location.href).searchParams;
    const a: Attribution = {
      source: q.get("utm_source") ?? q.get("source") ?? undefined,
      campaign: q.get("utm_campaign") ?? q.get("campaign") ?? undefined,
      content: q.get("utm_content") ?? q.get("content") ?? undefined,
      ref: q.get("ref") ?? undefined,
    };
    // the Mini App opened from the bot menu carries no UTM: it still came from Telegram
    if (!a.source && (/[#&]tgWebApp(Data|Platform|Version)=/.test(window.location.hash) || sessionStorage.getItem("ld_in_telegram") === "1")) { a.source = "telegram"; a.content = a.content ?? "menu"; }
    if (Object.values(a).some(Boolean)) localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* ignore */
  }
}

export function getFirstTouch(): Attribution {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Attribution) : {};
  } catch {
    return {};
  }
}
