import type { CSSProperties, ReactNode } from "react";
import type { ProductVisual as ProductVisualType } from "../data/products";
import "./ProductVisual.css";

// One shared 3D stage for all module scenes (perspective + a preserve-3d stage that leans with
// the card's pointer tilt, see --tilt-x/--tilt-y in ProductCard.css). Each module gets its own
// metaphor on top of it; everything animates with transform/opacity only (compositor-friendly).
function Scene({ type, children }: { type: ProductVisualType; children: ReactNode }) {
  return (
    <div className={`pv pv-${type}`} aria-hidden="true">
      <div className="pv-stage">
        <div className="pv-canvas">{children}</div>
      </div>
    </div>
  );
}

const vars = (v: Record<string, string | number>) => v as CSSProperties;

/** A real box: front, top, right and left faces in 3D. Height is `--h`, set by the caller. */
function Cuboid({ h, i, className = "", label }: { h: number; i: number; className?: string; label?: string }) {
  return (
    <span className={`cb ${className}`} style={vars({ "--h": `${h}px`, "--i": i })}>
      <b className="cb-f cb-front">{label && <em>{label}</em>}</b>
      <b className="cb-f cb-top" />
      <b className="cb-f cb-right" />
      <b className="cb-f cb-left" />
    </span>
  );
}

// Mon..Sun: the workload of each day; the last two are the weekend
const WEEK_DAYS = [
  { d: "П", h: 62 },
  { d: "В", h: 82 },
  { d: "С", h: 50 },
  { d: "Ч", h: 92 },
  { d: "П", h: 72 },
  { d: "С", h: 38 },
  { d: "В", h: 28 },
];
// [income, expense] per period
const FINANCE_PAIRS: [number, number][] = [
  [70, 34],
  [50, 56],
  [84, 40],
  [62, 28],
];
const FULL_MODULES = ["habits", "tasks", "today", "week", "finance", "analytics"];

export function ProductVisual({ type }: { type: ProductVisualType }) {
  switch (type) {
    // HABITS: a calendar plate where a streak of days lights up and rises, with a progress ring.
    case "habits":
      return (
        <Scene type={type}>
          <div className="hb-plate">
            {Array.from({ length: 21 }).map((_, i) => (
              <i key={i} style={vars({ "--i": i })} />
            ))}
          </div>
          <svg className="hb-ring" viewBox="0 0 40 40">
            <circle className="hb-ring-bg" cx="20" cy="20" r="15" />
            <circle className="hb-ring-fg" cx="20" cy="20" r="15" pathLength="100" />
          </svg>
        </Scene>
      );

    // TASKS: priority cards in depth; the front one gets checked (TODO -> DONE), drops to the back, the rest move up.
    case "tasks":
      return (
        <Scene type={type}>
          <div className="tk-stack">
            {[0, 1, 2].map((i) => (
              <div key={i} className={`tk-card tk-${i}`}>
                <span className="tk-box">
                  <u />
                </span>
                <span className="tk-line">
                  <u />
                </span>
                <span className="tk-dot" />
              </div>
            ))}
          </div>
        </Scene>
      );

    // TODAY: one volumetric date sheet in focus, a ring of items orbiting it and the current block on a timeline.
    case "today": {
      const now = new Date();
      const weekday = now.toLocaleDateString("ru-RU", { weekday: "short" }).replace(".", "").toUpperCase();
      return (
        <Scene type={type}>
          <div className="td-orbit">
            <div className="td-spin">
              <i className="td-dot d1" />
              <i className="td-dot d2" />
              <i className="td-dot d3" />
            </div>
          </div>
          <div className="td-sheet">
            <span className="td-rings">
              <i />
              <i />
            </span>
            <span className="td-wd">{weekday}</span>
            <span className="td-day">{now.getDate()}</span>
          </div>
          <div className="td-timeline">
            <i className="td-block" />
          </div>
        </Scene>
      );
    }

    // WEEK: seven solid day-columns on a floor; the active day rises and lights up in turn.
    case "week": {
      const today = (new Date().getDay() + 6) % 7; // Monday = 0
      return (
        <Scene type={type}>
          <div className="wk-row">
            {WEEK_DAYS.map(({ d, h }, i) => (
              <Cuboid
                key={i}
                h={h}
                i={i}
                label={d}
                className={`${i >= 5 ? "cb-ice" : "cb-violet"} ${i === today ? "cb-today" : ""}`}
              />
            ))}
            <span className="pv-floor" />
          </div>
        </Scene>
      );
    }

    // FINANCE: income / expense bars breathing in opposite phases under a balance beam.
    case "finance":
      return (
        <Scene type={type}>
          <div className="fn-row">
            {FINANCE_PAIRS.map(([income, expense], i) => (
              <span key={i} className="fn-pair" style={vars({ "--i": i })}>
                <Cuboid h={income} i={i} className="cb-violet cb-inc" />
                <Cuboid h={expense} i={i} className="cb-ice cb-exp" />
              </span>
            ))}
            <span className="pv-floor" />
          </div>
          <span className="fn-beam">
            <i />
          </span>
          <div className="fn-legend">
            <span className="inc">Доходы</span>
            <span className="exp">Расходы</span>
            <span className="bal">Баланс</span>
          </div>
        </Scene>
      );

    // ANALYTICS: three data layers (trend, bars, radial) that spread apart, then merge into one picture.
    case "analytics":
      return (
        <Scene type={type}>
          <div className="an-stack">
            <div className="an-layer an-l1">
              <span className="an-tag">HABITS</span>
              <svg viewBox="0 0 120 60">
                <polyline points="0,48 20,38 40,42 62,24 84,30 120,10" />
                <circle cx="62" cy="24" r="2.5" />
                <circle cx="120" cy="10" r="2.5" />
              </svg>
            </div>
            <div className="an-layer an-l2">
              <span className="an-tag">TASKS</span>
              {[40, 62, 34, 78, 56, 90, 66].map((h, i) => (
                <i key={i} style={vars({ "--bh": `${h}%` })} />
              ))}
            </div>
            <div className="an-layer an-l3">
              <span className="an-tag">FINANCE</span>
              <span className="an-ring" />
              <i className="an-dot a" />
              <i className="an-dot b" />
            </div>
            <span className="an-core" />
          </div>
          <span className="an-caption">Общая картина</span>
        </Scene>
      );

    // FULL: a core with all six modules orbiting it, data flowing in from each one.
    case "full":
      return (
        <Scene type={type}>
          <div className="fl-orbit">
            <div className="fl-spin">
              {FULL_MODULES.map((m, i) => (
                <div key={m} className="fl-arm" style={vars({ "--a": `${i * 60}deg` })}>
                  <span className="fl-ray" style={vars({ "--i": i })} />
                  <span className={`fl-sat fl-${m}`} />
                </div>
              ))}
            </div>
          </div>
          <div className="fl-core">
            <span className="fl-glow" />
            <i className="fl-core-a" />
            <i className="fl-core-b" />
          </div>
        </Scene>
      );

    default:
      return null;
  }
}
