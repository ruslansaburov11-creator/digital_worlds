import { useEffect, useMemo, useRef } from "react";
import type { CSSProperties } from "react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import "./GlobalStars.css";

const SPREAD = 2400;

function generateShadows(count: number): string {
  const shadows: string[] = [];
  for (let i = 0; i < count; i++) {
    const x = Math.floor(Math.random() * SPREAD);
    const y = Math.floor(Math.random() * SPREAD);
    shadows.push(`${x}px ${y}px #fff`);
  }
  return shadows.join(", ");
}

interface ShootingStar {
  top: number;
  left: number;
  angle: number;
  dx: number;
  dy: number;
  duration: number;
  delay: number;
}

function generateShootingStars(count: number): ShootingStar[] {
  const stars: ShootingStar[] = [];
  for (let i = 0; i < count; i++) {
    const angle = 20 + Math.random() * 20;
    stars.push({
      top: Math.random() * 40,
      left: Math.random() * 70,
      angle,
      dx: 260 + Math.random() * 160,
      dy: 130 + Math.random() * 90,
      duration: 9 + Math.random() * 6,
      delay: -(Math.random() * 20),
    });
  }
  return stars;
}

// A lightweight, pure-CSS starfield fixed behind the whole page — keeps the
// cosmic atmosphere going past the hero without repeating the WebGL scene
// (which stays where the immersive parallax/orb interaction actually matters).
export function GlobalStars() {
  const root = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  // very light parallax: the three star layers drift at slightly different speeds while scrolling
  // (--sy feeds the layer transforms in GlobalStars.css). One passive, rAF-throttled listener.
  useEffect(() => {
    const el = root.current;
    if (!el || reducedMotion) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      el.style.setProperty("--sy", String(Math.round(window.scrollY)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  const small = useMemo(() => generateShadows(160), []);
  const smallB = useMemo(() => generateShadows(160), []);
  const medium = useMemo(() => generateShadows(70), []);
  const mediumB = useMemo(() => generateShadows(70), []);
  const large = useMemo(() => generateShadows(35), []);
  const shootingStars = useMemo(() => generateShootingStars(3), []);

  return (
    <div ref={root} className="global-stars" aria-hidden="true">
      <span className="star-layer star-small" style={{ boxShadow: small }} />
      <span className="star-layer star-small star-small-b" style={{ boxShadow: smallB }} />
      <span className="star-layer star-medium" style={{ boxShadow: medium }} />
      <span className="star-layer star-medium star-medium-b" style={{ boxShadow: mediumB }} />
      <span className="star-layer star-large" style={{ boxShadow: large }} />
      {shootingStars.map((star, i) => (
        <span
          key={i}
          className="shooting-star"
          style={
            {
              top: `${star.top}%`,
              left: `${star.left}%`,
              "--angle": `${star.angle}deg`,
              "--dx": `${star.dx}px`,
              "--dy": `${star.dy}px`,
              animationDuration: `${star.duration}s`,
              animationDelay: `${star.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
