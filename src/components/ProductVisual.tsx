import type { ProductVisual as ProductVisualType } from "../data/products";
import { useReducedMotion } from "../hooks/useReducedMotion";
import "./ProductVisual.css";

export function ProductVisual({ type }: { type: ProductVisualType }) {
  const reducedMotion = useReducedMotion();

  switch (type) {
    case "planner":
      return (
        <div className="pv pv-planner" aria-hidden="true">
          {Array.from({ length: 7 }).map((_, i) => (
            <span key={i} className="pv-planner-col" style={{ animationDelay: `${i * 0.15}s` }} />
          ))}
        </div>
      );
    case "habits":
      return (
        <div className="pv pv-habits" aria-hidden="true">
          <div className="pv-habits-orbit">
            {Array.from({ length: 8 }).map((_, i) => (
              <span key={i} className="pv-habits-dot" style={{ animationDelay: `${i * 0.22}s` }} />
            ))}
          </div>
        </div>
      );
    case "tasks":
      return (
        <div className="pv pv-tasks" aria-hidden="true">
          <span className="pv-tasks-block b1" />
          <span className="pv-tasks-block b2" />
          <span className="pv-tasks-block b3" />
        </div>
      );
    case "finance":
      return (
        <div className="pv pv-finance" aria-hidden="true">
          <svg viewBox="0 0 200 90" className="pv-finance-graph">
            <polyline
              className="pv-graph-line"
              points="0,70 30,55 60,60 90,30 120,42 150,15 180,24 200,8"
              fill="none"
              stroke="url(#financeGradient)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {reducedMotion ? (
              <circle className="pv-graph-dot" r="3.5" cx="200" cy="8" fill="#f0e6ff" />
            ) : (
              <circle className="pv-graph-dot" r="3.5" fill="#f0e6ff">
                <animateMotion
                  dur="3s"
                  repeatCount="indefinite"
                  path="M0,70 L30,55 L60,60 L90,30 L120,42 L150,15 L180,24 L200,8"
                />
              </circle>
            )}
            <defs>
              <linearGradient id="financeGradient" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#8b3dff" />
                <stop offset="100%" stopColor="#f5f3f8" />
              </linearGradient>
            </defs>
          </svg>
        </div>
      );
    case "bundle":
      return (
        <div className="pv pv-bundle" aria-hidden="true">
          <div className="pv-bundle-tile">
            <div className="pv-bundle-bars">
              {Array.from({ length: 4 }).map((_, i) => (
                <span key={i} style={{ animationDelay: `${i * 0.15}s` }} />
              ))}
            </div>
          </div>
          <div className="pv-bundle-tile">
            <div className="pv-bundle-orbit-mini">
              {Array.from({ length: 4 }).map((_, i) => (
                <span key={i} style={{ animationDelay: `${i * 0.22}s` }} />
              ))}
            </div>
          </div>
          <div className="pv-bundle-tile">
            <div className="pv-bundle-blocks-mini">
              <span className="bb1" />
              <span className="bb2" />
            </div>
          </div>
          <div className="pv-bundle-tile">
            <svg viewBox="0 0 60 40" className="pv-bundle-graph-mini">
              <polyline
                className="pv-graph-line"
                points="0,30 15,22 30,25 45,10 60,15"
                fill="none"
                stroke="url(#bundleGraphGradient)"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {reducedMotion ? (
                <circle className="pv-graph-dot" r="2" cx="60" cy="15" fill="#f0e6ff" />
              ) : (
                <circle className="pv-graph-dot" r="2" fill="#f0e6ff">
                  <animateMotion dur="2.4s" repeatCount="indefinite" path="M0,30 L15,22 L30,25 L45,10 L60,15" />
                </circle>
              )}
              <defs>
                <linearGradient id="bundleGraphGradient" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#8b3dff" />
                  <stop offset="100%" stopColor="#f5f3f8" />
                </linearGradient>
              </defs>
            </svg>
          </div>
        </div>
      );
    default:
      return null;
  }
}
