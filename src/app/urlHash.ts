// The address as it was when the page opened. Supabase removes the "#access_token=..." part of a recovery / confirmation link
// right after it has read it, so anything that needs to know HOW the person arrived has to look here (this module is imported
// before the Supabase client is created).
export const INITIAL_HASH = typeof window === "undefined" ? "" : window.location.hash;
export const INITIAL_SEARCH = typeof window === "undefined" ? "" : window.location.search;

export interface LinkParams { type: string | null; hasToken: boolean; errorCode: string | null }
export function readLinkParams(hash = INITIAL_HASH): LinkParams {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  return { type: p.get("type"), hasToken: !!p.get("access_token"), errorCode: p.get("error_code") ?? p.get("error") };
}
