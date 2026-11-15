import type { FutureIcon as FutureIconType } from "../data/futureProducts";

// Four line icons in the site's violet, each with its own small motion (see ComingSoonSection.css).
// Strokes only, no fills: they stay transparent over the starfield.
export function FutureIcon({ type }: { type: FutureIconType }) {
  const common = { viewBox: "0 0 64 64", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  switch (type) {
    // AI guide: an open book with a spark rising from the pages
    case "guide":
      return (
        <svg {...common} className="fi fi-guide" aria-hidden="true">
          <path d="M8 22c8-3 16-2 24 3 8-5 16-6 24-3v28c-8-3-16-2-24 3-8-5-16-6-24-3z" />
          <path d="M32 25v28" />
          <path d="M14 31c5-1.2 9-.8 13 1M14 38c5-1.2 9-.8 13 1" className="fi-lines" />
          <path d="M45 8v10M40 13h10" className="fi-spark" />
          <path d="M53 20v5M50.5 22.5h5" className="fi-spark s2" />
        </svg>
      );
    // Mini-course: a lesson screen with a play mark and a progress line
    case "mini":
      return (
        <svg {...common} className="fi fi-mini" aria-hidden="true">
          <rect x="8" y="12" width="48" height="34" rx="5" />
          <path d="M28 21l11 8-11 8z" className="fi-play" />
          <path d="M14 53h36" className="fi-track" />
          <path d="M14 53h36" className="fi-progress" />
        </svg>
      );
    // Full course: ascending steps with a star at the summit
    case "course":
      return (
        <svg {...common} className="fi fi-course" aria-hidden="true">
          <path d="M8 54h48" />
          <path d="M12 54V44h10v10M22 44V34h10v20M32 34V24h10v30" className="fi-steps" />
          <path d="M42 24V14" />
          <path d="M48 8l2.4 4.9 5.4.8-3.9 3.8.9 5.4L48 20.4l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8z" className="fi-star" />
        </svg>
      );
    // Community: a ring of people-nodes around a bright centre
    case "community":
      return (
        <svg {...common} className="fi fi-community" aria-hidden="true">
          <g className="fi-links">
            <path d="M32 32L32 10M32 32L53 25M32 32L45 51M32 32L19 51M32 32L11 25" />
            <path d="M32 10L53 25L45 51L19 51L11 25Z" className="fi-ring" />
          </g>
          <circle cx="32" cy="10" r="3.2" className="fi-node" />
          <circle cx="53" cy="25" r="3.2" className="fi-node n2" />
          <circle cx="45" cy="51" r="3.2" className="fi-node n3" />
          <circle cx="19" cy="51" r="3.2" className="fi-node n4" />
          <circle cx="11" cy="25" r="3.2" className="fi-node n5" />
          <circle cx="32" cy="32" r="5.5" className="fi-core" />
        </svg>
      );
  }
}
