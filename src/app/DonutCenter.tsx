// The centre of a donut: a short percentage that always fits, the exact total printed UNDER the donut where it can wrap
// (a long amount such as ₽ 2 000 000 000 must never be squeezed into the small circle).
import { percentLabel } from "../lib/financeStats";

export function DonutCenter({ percent, caption }: { percent: number | null; caption?: string }) {
  if (percent === null) return null;
  return (
    <div className="donut-center donut-center-pct" title={caption}>
      <span className="dc-main">{percentLabel(percent)}</span>
      {caption && <span className="dc-cap">{caption}</span>}
    </div>
  );
}

/** exact total under the donut: wraps, never overflows, selectable */
export function DonutTotal({ label, value }: { label: string; value: string }) {
  return (
    <div className="fn-donut-total" aria-label={`${label}: ${value}`}>
      <span className="fn-donut-total-label">{label}</span>
      <span className="fn-donut-total-value">{value}</span>
    </div>
  );
}
