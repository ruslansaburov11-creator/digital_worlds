// Two small chart pieces drawn with plain SVG / CSS (no chart library: the site's bundle stays lean).
export interface Slice { label: string; value: number; color: string }

/** the middle number shrinks so that long amounts ("74 050,50") stay inside the ring */
const fontFor = (t: string) => (t.length <= 4 ? 26 : Math.max(11, Math.min(26, Math.floor(68 / (t.length * 0.62)))));

/** Doughnut with a number in the middle. Zero total draws an empty ring. */
export function Donut({ slices, center, size = 150 }: { slices: Slice[]; center: string | number; size?: number }) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  const r = 52, c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 140 140" width={size} height={size} role="img" aria-label={slices.map((s) => `${s.label}: ${s.value}`).join(", ")}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="var(--card-border)" strokeWidth="16" />
      {total > 0 && slices.filter((s) => s.value > 0).map((s) => {
        const len = (s.value / total) * c;
        const el = <circle key={s.label} cx="70" cy="70" r={r} fill="none" stroke={s.color} strokeWidth="16" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />;
        offset += len;
        return el;
      })}
      <text x="70" y="75" textAnchor="middle" dominantBaseline="middle" fontSize={fontFor(String(center))} fontWeight="700" fill="var(--white)">{center}</text>
    </svg>
  );
}

/** Horizontal bars, one per item, scaled to the largest value. */
export function HBars({ items, format }: { items: Slice[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="hbars">
      {items.map((i) => (
        <div className="hbar" key={i.label}>
          <span className="hbar-label">{i.label}</span>
          <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(i.value / max) * 100}%`, background: i.color }} /></span>
          <b className="hbar-value">{format ? format(i.value) : i.value}</b>
        </div>
      ))}
    </div>
  );
}

/** Vertical stacked bars, one column per label (e.g. load per weekday). */
export function StackedBars({ labels, series, height = 170 }: { labels: string[]; series: Array<{ name: string; color: string; data: number[] }>; height?: number }) {
  const totals = labels.map((_, i) => series.reduce((n, s) => n + (s.data[i] || 0), 0));
  const max = Math.max(1, ...totals);
  const W = 320, H = height, padL = 22, padB = 22, padT = 8;
  const bw = (W - padL) / labels.length;
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: 240, display: "block", margin: "0 auto" }} role="img" aria-label={labels.map((l, i) => `${l}: ${totals[i]}`).join(", ")}>
        {[0, 0.5, 1].map((f) => <line key={f} x1={padL} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="var(--card-border)" strokeWidth="1" />)}
        {[0, max].map((v) => <text key={v} x={padL - 4} y={y(v) + 3} textAnchor="end" fontSize="9" fill="var(--muted)">{Math.round(v)}</text>)}
        {labels.map((l, i) => {
          let acc = 0;
          return (
            <g key={l}>
              {series.map((s) => {
                const v = s.data[i] || 0;
                if (!v) return null;
                const top = y(acc + v), bottom = y(acc);
                acc += v;
                return <rect key={s.name} x={padL + i * bw + bw * 0.2} width={bw * 0.6} y={top} height={Math.max(0, bottom - top - 1)} rx="3" fill={s.color} />;
              })}
              <text x={padL + i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--muted)">{l}</text>
            </g>
          );
        })}
      </svg>
      <div className="chart-legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
    </div>
  );
}

/** Area line over labels; null points are gaps (not zero). `max` fixes the top of the scale (e.g. 100 for percent). */
export function LineChart({ labels, data, color = "#59C7A6", max = 100, suffix = "%", height = 170 }: { labels: string[]; data: Array<number | null>; color?: string; max?: number; suffix?: string; height?: number }) {
  const W = 320, H = height, padL = 28, padB = 22, padT = 8;
  const step = (W - padL - 8) / Math.max(1, labels.length - 1);
  const x = (i: number) => padL + i * step;
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
  const segs: Array<Array<[number, number]>> = [];
  let cur: Array<[number, number]> = [];
  data.forEach((v, i) => { if (v === null) { if (cur.length) segs.push(cur); cur = []; } else cur.push([x(i), y(v)]); });
  if (cur.length) segs.push(cur);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: 240, display: "block", margin: "0 auto" }} role="img" aria-label={labels.map((l, i) => `${l}: ${data[i] === null ? "нет данных" : data[i] + suffix}`).join(", ")}>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => <g key={f}><line x1={padL} x2={W - 8} y1={y(max * f)} y2={y(max * f)} stroke="var(--card-border)" strokeWidth="1" /><text x={padL - 4} y={y(max * f) + 3} textAnchor="end" fontSize="9" fill="var(--muted)">{Math.round(max * f)}</text></g>)}
      {segs.map((s, k) => (
        <g key={k}>
          {s.length > 1 && <path d={`M${s[0][0]},${y(0)} ${s.map((p) => `L${p[0]},${p[1]}`).join(" ")} L${s[s.length - 1][0]},${y(0)} Z`} fill={color} opacity="0.16" />}
          <polyline points={s.map((p) => p.join(",")).join(" ")} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
          {labels.length <= 31 && s.map((p, i) => <circle key={i} cx={p[0]} cy={p[1]} r="3" fill={color} />)}
        </g>
      ))}
      {labels.map((l, i) => (i % Math.max(1, Math.ceil(labels.length / 8)) === 0 ? <text key={l + i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--muted)">{l}</text> : null))}
    </svg>
  );
}

/** Side-by-side bars per label (e.g. income and expense per day). Labels are thinned out so they never collide. */
export function GroupedBars({ labels, series, height = 180, format }: { labels: string[]; series: Array<{ name: string; color: string; data: number[] }>; height?: number; format?: (n: number) => string }) {
  const max = Math.max(1, ...series.flatMap((s) => s.data));
  const W = 320, H = height, padL = 4, padB = 22, padT = 8;
  const bw = (W - padL) / labels.length;
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / max);
  const every = Math.max(1, Math.ceil(labels.length / 8));
  const fmt = format ?? ((n: number) => String(Math.round(n)));
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: 240, display: "block", margin: "0 auto" }} role="img" aria-label={labels.map((l, i) => `${l}: ${series.map((s) => `${s.name} ${fmt(s.data[i] || 0)}`).join(", ")}`).join("; ")}>
        {[0, 0.5, 1].map((f) => <line key={f} x1={padL} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="var(--card-border)" strokeWidth="1" />)}
        {labels.map((l, i) => (
          <g key={l + i}>
            {series.map((s, k) => {
              const v = s.data[i] || 0;
              const w = (bw * 0.8) / series.length;
              const top = y(v);
              return v > 0 ? <rect key={s.name} x={padL + i * bw + bw * 0.1 + k * w} width={Math.max(1, w - 0.5)} y={top} height={Math.max(0, y(0) - top)} rx="1.5" fill={s.color}><title>{`${l}: ${s.name} ${fmt(v)}`}</title></rect> : null;
            })}
            {i % every === 0 && <text x={padL + i * bw + bw / 2} y={H - 6} textAnchor="middle" fontSize="9" fill="var(--muted)">{l}</text>}
          </g>
        ))}
      </svg>
      <div className="chart-legend">{series.map((s) => <span key={s.name}><i style={{ background: s.color }} />{s.name}</span>)}</div>
    </div>
  );
}
