import { useEffect } from "react";
import type { RefObject } from "react";

// Marks an element `data-paused="true"` while it is scrolled out of view, so CSS can pause
// its infinite animations (see ProductCard.css). Six 3D scenes on one page stay cheap because
// only the ones actually on screen keep animating. No state: it never re-renders React.
export function usePauseOffscreen(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        el.dataset.paused = entry.isIntersecting ? "false" : "true";
      },
      { rootMargin: "120px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
}
