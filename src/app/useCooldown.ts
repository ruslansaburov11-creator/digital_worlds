import { useCallback, useEffect, useState } from "react";
import { cooldownLeft, startCooldown } from "../lib/rateLimit";

/** A visible, reload-proof lock for a form after a rate limit. left > 0 means "do not send". */
export function useCooldown(key: string) {
  const [left, setLeft] = useState(() => cooldownLeft(key));
  useEffect(() => {
    if (left <= 0) return;
    const t = window.setTimeout(() => setLeft(cooldownLeft(key)), 1000);
    return () => window.clearTimeout(t);
  }, [left, key]);
  const lock = useCallback((seconds: number) => { startCooldown(key, seconds); setLeft(seconds); }, [key]);
  return { left, lock };
}
