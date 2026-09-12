import { useEffect, useRef } from "react";

interface ParallaxState {
  x: number; // -1 .. 1
  y: number; // -1 .. 1
}

// Tracks normalized pointer position within the viewport for subtle parallax effects.
export function useMouseParallax(enabled: boolean = true) {
  const state = useRef<ParallaxState>({ x: 0, y: 0 });

  useEffect(() => {
    if (!enabled) return;

    const handleMove = (event: PointerEvent) => {
      const x = (event.clientX / window.innerWidth) * 2 - 1;
      const y = (event.clientY / window.innerHeight) * 2 - 1;
      state.current = { x, y };
    };

    window.addEventListener("pointermove", handleMove);
    return () => window.removeEventListener("pointermove", handleMove);
  }, [enabled]);

  return state;
}
