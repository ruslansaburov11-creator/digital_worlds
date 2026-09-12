import { useEffect, useRef } from "react";

// Returns a ref with scroll progress (0..1) over the given distance in pixels.
export function useScrollProgress(distance: number = 900) {
  const progress = useRef(0);

  useEffect(() => {
    const handleScroll = () => {
      progress.current = Math.min(1, Math.max(0, window.scrollY / distance));
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [distance]);

  return progress;
}
