import { useEffect, useRef } from "react";

// Live plasma inside the glass orb of the hero artwork. The sphere itself (glass, glow, depth, hands)
// is the artwork's own and is not redrawn: this canvas is transparent and draws only the energy core
// and the discharges. It is a small storm, not a set of lines:
//  - discharges are born at the core, flash up fast, flicker, fade and are replaced by new ones elsewhere
//    (nothing rotates; every one has its own direction, length, brightness, lifetime and thickness);
//  - each one is re-shaped many times a second (a crackle, not a slow swing), is thicker in places and
//    thinner in others, and may fork, throw a short side branch, or twin off a second discharge;
//  - the ones that reach the glass hit it: a bright splash plus small splinters along the surface;
//  - the core is a living lump of light that surges every time something fires.
// One 2D canvas, no libraries. Pauses off-screen and on a hidden tab. On desktop new discharges tend to
// fire toward the cursor when it is near the orb.

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const angleDist = (a: number, b: number) => Math.abs(((((b - a) % TAU) + TAU + Math.PI) % TAU) - Math.PI);

// the artwork's bright core sits a little below the sphere's centre (in units of the sphere radius)
const CORE_X = 0.01;
const CORE_Y = 0.36;
const GLASS = 0.94; // where a full discharge meets the glass
const K = 14; // control points per discharge

type Branch = { at: number; side: number; len: number; spread: number; off: Float32Array };
type Strike = {
  born: number;
  life: number;
  dir: number;
  reach: number; // 1 = hits the glass, less = dies out inside
  power: number;
  width: number;
  amp: number;
  off: Float32Array;
  wj: Float32Array; // thickness variation along the discharge
  next: number; // when to re-shape
  flick: number;
  branches: Branch[];
  splinters: number[]; // angles for the contact splinters
};

const noise = (n: number) => {
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) r[i] = rand(-1, 1);
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = (r[Math.max(0, i - 1)] + r[i] * 2 + r[Math.min(n - 1, i + 1)]) / 4;
  return o;
};

export function HeroPlasma() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const phone = window.matchMedia("(max-width: 760px)").matches;
    const target = phone ? 11 : 18; // discharges alive at once
    const strikes: Strike[] = [];
    let surge = 0;
    let lastT = 0;

    let size = 0;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      size = Math.max(1, Math.round(rect.width * dpr));
      canvas.width = size;
      canvas.height = size;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    let px = -9999;
    let py = -9999;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        px = e.clientX;
        py = e.clientY;
      }
    };
    if (finePointer) window.addEventListener("pointermove", onMove, { passive: true });

    // the cursor, as a pull strength and a direction from the core
    const cursor = () => {
      if (px < -9000) return { pull: 0, toward: 0 };
      const rect = wrap!.getBoundingClientRect();
      const mx = px - (rect.left + rect.width / 2);
      const my = py - (rect.top + rect.height / 2);
      const dist = Math.hypot(mx, my) / (rect.width / 2);
      const k = rect.width / 2;
      return {
        pull: 1 - smooth(1.2, 2.8, dist),
        toward: Math.atan2(my - CORE_Y * k, mx - CORE_X * k),
      };
    };

    // distance from the core along direction `a` to the inner surface (unit sphere)
    const toGlass = (a: number) => {
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const b = CORE_X * dx + CORE_Y * dy;
      const c = CORE_X * CORE_X + CORE_Y * CORE_Y - GLASS * GLASS;
      return -b + Math.sqrt(b * b - c);
    };

    function spawn(time: number, dirHint?: number, twin = false) {
      const { pull, toward } = cursor();
      let dir: number;
      if (dirHint !== undefined) dir = dirHint + rand(-0.3, 0.3);
      else if (pull > 0.1 && Math.random() < pull * 0.75) dir = toward + rand(-0.45, 0.45);
      else {
        // best of three, so discharges do not pile up in one place
        dir = rand(0, TAU);
        let best = -1;
        for (let i = 0; i < 3; i++) {
          const cand = rand(0, TAU);
          const gap = strikes.reduce((m, s) => Math.min(m, angleDist(cand, s.dir)), Math.PI);
          if (gap > best) {
            best = gap;
            dir = cand;
          }
        }
      }
      const long = Math.random() < 0.22;
      const s: Strike = {
        born: time,
        life: long ? rand(0.8, 1.8) : rand(0.1, 0.4),
        dir,
        reach: Math.random() < 0.7 ? 1 : rand(0.45, 0.88),
        power: rand(0.55, 1.1) * (1 + (pull > 0.1 ? pull * 0.25 : 0)),
        width: rand(0.7, 1.5),
        amp: rand(0.05, 0.14),
        off: noise(K + 1),
        wj: noise(K + 1),
        next: time,
        flick: 1,
        branches: Array.from({ length: Math.floor(rand(1, long ? 5 : 4)) }, () => ({
          at: rand(0.22, 0.8),
          side: Math.random() < 0.5 ? -1 : 1,
          len: rand(0.1, 0.28),
          spread: rand(0.45, 0.95),
          off: noise(7),
        })),
        splinters: [rand(-1, 1), rand(-1, 1), rand(-1, 1)],
      };
      strikes.push(s);
      surge = Math.min(0.7, surge + 0.16 * s.power);
      // sometimes it splits in two
      if (!twin && Math.random() < 0.3) spawn(time, dir, true);
    }

    function update(time: number, dt: number) {
      surge *= Math.exp(-dt * 3.2);
      for (let i = strikes.length - 1; i >= 0; i--) if (time - strikes[i].born > strikes[i].life) strikes.splice(i, 1);
      let tries = 0;
      while (strikes.length < target && tries++ < 4 && Math.random() < dt * 55) spawn(time);
      if (strikes.length < Math.ceil(target * 0.7)) spawn(time);
      for (const s of strikes) {
        if (time < s.next) continue;
        // re-shape: keep part of the old shape, mix in new crackle
        const fresh = noise(K + 1);
        for (let k = 0; k <= K; k++) s.off[k] = s.off[k] * 0.5 + fresh[k] * 0.5;
        const fw = noise(K + 1);
        for (let k = 0; k <= K; k++) s.wj[k] = s.wj[k] * 0.6 + fw[k] * 0.4;
        s.branches.forEach((b) => {
          const f = noise(7);
          for (let k = 0; k < 7; k++) b.off[k] = b.off[k] * 0.4 + f[k] * 0.6;
        });
        s.dir += rand(-0.04, 0.04);
        s.flick = rand(0.55, 1.2);
        const age = (time - s.born) / s.life;
        if (age > 0.65 && Math.random() < 0.4) s.flick *= 0.25; // stutter while dying
        s.next = time + rand(0.03, 0.08);
      }
    }

    function draw(time: number) {
      const c = ctx!;
      const R = size / 2;
      const px1 = R / 110;
      const cx = CORE_X * R;
      const cy = CORE_Y * R;
      c.setTransform(1, 0, 0, 1, R, R);
      c.clearRect(-R, -R, size, size);
      c.save();
      c.beginPath();
      c.arc(0, 0, R * 0.97, 0, TAU);
      c.clip(); // nothing leaves the glass

      const pulse = 0.88 + 0.1 * Math.sin(time * 2.1) + 0.06 * Math.sin(time * 5.7 + 1.3);
      const energy = pulse * (1 + surge);

      const run = (xs: ArrayLike<number>, ys: ArrayLike<number>, from: number, to: number, width: number, I: number) => {
        c.lineCap = "round";
        c.lineJoin = "round";
        const path = () => {
          c.beginPath();
          c.moveTo(xs[from], ys[from]);
          for (let k = from + 1; k <= to; k++) c.lineTo(xs[k], ys[k]);
          c.stroke();
        };
        c.globalCompositeOperation = "source-over";
        c.strokeStyle = `rgba(75,35,240,${Math.min(0.5, 0.3 * I)})`;
        c.lineWidth = width * 9;
        path();
        c.globalCompositeOperation = "lighter";
        c.strokeStyle = `rgba(170,140,255,${Math.min(1, 0.6 * I)})`;
        c.lineWidth = width * 3.4;
        path();
        c.strokeStyle = `rgba(255,248,255,${Math.min(1, I)})`;
        c.lineWidth = Math.max(0.8, width * 1.35);
        path();
      };

      for (const s of strikes) {
        const age = (time - s.born) / s.life;
        const env = smooth(0, 0.1, age) * (1 - smooth(0.55, 1, age));
        const I = s.power * env * s.flick;
        if (I < 0.05) continue;

        const len = toGlass(s.dir) * s.reach * R;
        const dx = Math.cos(s.dir);
        const dy = Math.sin(s.dir);
        const nx = -dy;
        const ny = dx;
        const xs = new Float32Array(K + 1);
        const ys = new Float32Array(K + 1);
        for (let k = 0; k <= K; k++) {
          const t = k / K;
          const o = s.off[k] * s.amp * len * Math.sin(Math.PI * t) ** 0.6;
          xs[k] = cx + dx * len * t + nx * o;
          ys[k] = cy + dy * len * t + ny * o;
        }

        // thicker and thinner in places, thinning toward the end, brightening at the glass
        for (let k = 0; k < K; k++) {
          const t = (k + 0.5) / K;
          const w = px1 * s.width * (1 - 0.45 * t) * (0.7 + 0.5 * (0.5 + 0.5 * s.wj[k]));
          run(xs, ys, k, k + 1, w, I * (0.8 + 0.3 * t));
        }

        // side branches: thin, dim, dying out
        for (const b of s.branches) {
          const idx = Math.max(2, Math.min(K - 3, Math.round(b.at * K)));
          const tx = xs[idx + 1] - xs[idx - 1];
          const ty = ys[idx + 1] - ys[idx - 1];
          let a = Math.atan2(ty, tx) + b.side * b.spread;
          const step = (b.len * len) / 6;
          const bx = new Float32Array(7);
          const by = new Float32Array(7);
          bx[0] = xs[idx];
          by[0] = ys[idx];
          for (let k = 1; k <= 6; k++) {
            a += b.off[k] * 0.35;
            bx[k] = bx[k - 1] + Math.cos(a) * step;
            by[k] = by[k - 1] + Math.sin(a) * step;
          }
          for (let k = 0; k < 6; k++) run(bx, by, k, k + 1, px1 * s.width * 0.55 * (1 - k * 0.12), I * 0.65 * (1 - k * 0.1));
        }

        const ex = xs[K];
        const ey = ys[K];
        c.globalCompositeOperation = "lighter";
        if (s.reach === 1) {
          // the hit: a bright splash on the glass, a hot centre, splinters crawling along the surface
          const r = R * (0.1 + 0.1 * Math.min(1.3, I));
          const g = c.createRadialGradient(ex, ey, 0, ex, ey, r);
          g.addColorStop(0, `rgba(255,255,255,${Math.min(1, 0.95 * I)})`);
          g.addColorStop(0.3, `rgba(215,185,255,${Math.min(1, 0.6 * I)})`);
          g.addColorStop(1, "rgba(120,70,255,0)");
          c.fillStyle = g;
          c.fillRect(ex - r, ey - r, r * 2, r * 2);

          const around = Math.atan2(ey, ex) + Math.PI / 2; // along the glass
          s.splinters.forEach((sp, i) => {
            const a = around + (i % 2 ? 1 : -1) * (0.35 + 0.5 * Math.abs(sp)) + sp * 0.4;
            const l = R * (0.07 + 0.1 * Math.abs(sp)) * Math.min(1.2, I);
            const mx = ex + Math.cos(a - sp * 0.5) * l * 0.5 - ex * 0.04;
            const my = ey + Math.sin(a - sp * 0.5) * l * 0.5 - ey * 0.04;
            const sx = [ex, mx, ex + Math.cos(a) * l - ex * 0.08];
            const sy = [ey, my, ey + Math.sin(a) * l - ey * 0.08];
            run(sx, sy, 0, 2, px1 * 0.55, I * 0.7);
          });
        } else {
          const r = R * 0.05 * Math.min(1.2, I);
          const g = c.createRadialGradient(ex, ey, 0, ex, ey, r);
          g.addColorStop(0, `rgba(245,230,255,${0.8 * Math.min(1, I)})`);
          g.addColorStop(1, "rgba(150,100,255,0)");
          c.fillStyle = g;
          c.fillRect(ex - r, ey - r, r * 2, r * 2);
        }
      }

      // the core: a living lump of light, not a dot
      c.globalCompositeOperation = "lighter";
      const breath = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.75);
      breath.addColorStop(0, `rgba(160,110,255,${Math.min(1, 0.55 * energy)})`);
      breath.addColorStop(0.45, `rgba(115,65,245,${0.2 * energy})`);
      breath.addColorStop(1, "rgba(90,40,230,0)");
      c.fillStyle = breath;
      c.fillRect(cx - R * 0.75, cy - R * 0.75, R * 1.5, R * 1.5);

      const body = c.createRadialGradient(cx, cy, 0, cx, cy, R * 0.3);
      body.addColorStop(0, `rgba(250,235,255,${Math.min(1, 0.9 * energy)})`);
      body.addColorStop(0.45, `rgba(205,165,255,${Math.min(1, 0.5 * energy)})`);
      body.addColorStop(1, "rgba(160,110,255,0)");
      c.fillStyle = body;
      c.fillRect(cx - R * 0.3, cy - R * 0.3, R * 0.6, R * 0.6);

      for (let i = 0; i < 5; i++) {
        const bx = cx + Math.sin(time * (1.3 + i * 0.7) + i) * R * 0.05;
        const by = cy + Math.cos(time * (1.7 + i * 0.5) + i * 2) * R * 0.05;
        const br = R * (0.075 + 0.03 * Math.sin(time * (2.2 + i) + i)) * (0.9 + surge * 0.8);
        const bg = c.createRadialGradient(bx, by, 0, bx, by, br);
        bg.addColorStop(0, `rgba(255,255,255,${Math.min(1, 0.75 * energy)})`);
        bg.addColorStop(0.5, `rgba(235,205,255,${0.3 * energy})`);
        bg.addColorStop(1, "rgba(190,140,255,0)");
        c.fillStyle = bg;
        c.fillRect(bx - br, by - br, br * 2, br * 2);
      }

      c.restore();
    }

    if (reduced) {
      // a calm still frame: let a few discharges form, then draw once
      let t = 0;
      for (let i = 0; i < 40; i++) {
        t += 0.016;
        update(t, 0.016);
      }
      draw(t);
      return () => {
        ro.disconnect();
        window.removeEventListener("pointermove", onMove);
      };
    }

    let raf = 0;
    let visible = true;
    const loop = (ms: number) => {
      const time = ms / 1000;
      const dt = Math.min(0.05, lastT ? time - lastT : 0.016);
      lastT = time;
      if (visible && !document.hidden) {
        update(time, dt);
        draw(time);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
    });
    io.observe(wrap);

    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div className="orb-sphere" ref={wrapRef} aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  );
}
