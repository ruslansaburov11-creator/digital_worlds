// Anonymous analytics for the free materials library: opens, prompt copies, downloads and clicks to other places.
// What is stored: the event, the material, a random browser id (no name, no e-mail, no IP on our side) and where the
// visitor first came from (first-touch source / campaign / content, e.g. instagram / reel_001).
// It goes through one insert-only database function (public.log_material_event): the browser can write an event but can
// never read the table. Best effort: if the backend is not configured or the call fails, the page works the same.
import { supabase } from "./supabase";
import { getFirstTouch } from "./attribution";

export type MaterialEvent = "view" | "receive" | "copy_prompt" | "download" | "open_reel" | "open_telegram" | "open_related" | "open_product";

const VISITOR_KEY = "rv_visitor";

function visitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return "00000000-0000-4000-8000-000000000000";
  }
}

/** current page's own ?source=/?content= win over the first touch: a ManyChat link always says where it came from */
function origin() {
  const first = getFirstTouch();
  let q: URLSearchParams | null = null;
  try {
    q = new URL(window.location.href).searchParams;
  } catch {
    /* ignore */
  }
  const pick = (a: string, b: string) => q?.get(a) ?? q?.get(b) ?? undefined;
  return {
    source: pick("utm_source", "source") ?? first.source,
    campaign: pick("utm_campaign", "campaign") ?? first.campaign,
    content: pick("utm_content", "content") ?? first.content,
  };
}

const cut = (s: string | undefined, n: number) => (s ? s.slice(0, n) : null);

export function trackMaterial(event: MaterialEvent, slug: string, target?: string): void {
  if (!supabase) return;
  // one "view" per material per tab session: reloads do not inflate the numbers
  if (event === "view") {
    try {
      const k = `rv_viewed_${slug}`;
      if (sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, "1");
    } catch {
      /* ignore */
    }
  }
  const o = origin();
  void supabase
    .rpc("log_material_event", {
      p_event: event,
      p_material: slug,
      p_visitor: visitorId(),
      p_source: cut(o.source, 64),
      p_campaign: cut(o.campaign, 64),
      p_content: cut(o.content, 64),
      p_target: cut(target, 200),
    })
    .then(
      () => undefined,
      () => undefined,
    );
}
