import { useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";

// Drives the --tilt-x/--tilt-y/--glow-x/--glow-y CSS custom properties used
// by the card tilt + cursor-follow glow effect (see ProductCard/ServiceCard CSS).
export function useTiltGlow<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  function onPointerMove(event: ReactPointerEvent<T>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (event.clientX - rect.left) / rect.width - 0.5;
    const py = (event.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty("--tilt-x", `${(-py * 6).toFixed(2)}deg`);
    el.style.setProperty("--tilt-y", `${(px * 8).toFixed(2)}deg`);
    el.style.setProperty("--glow-x", `${(px + 0.5) * 100}%`);
    el.style.setProperty("--glow-y", `${(py + 0.5) * 100}%`);
  }

  function onPointerLeave() {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--tilt-x", "0deg");
    el.style.setProperty("--tilt-y", "0deg");
  }

  return { ref, onPointerMove, onPointerLeave };
}
