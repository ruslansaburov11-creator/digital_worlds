import { useEffect, useRef } from "react";
import { Chart, registerables, type ChartConfiguration } from "chart.js";
import { useTheme } from "./theme";

Chart.register(...registerables);

/**
 * One Chart.js chart (the original library and the original option sets). `build(theme)` returns the full config;
 * the chart is created once and then its data/options are patched, so a click on a habit cell animates like in Habit Flow.
 */
export function ChartCanvas({ build, className }: { build: (theme: "light" | "dark") => ChartConfiguration; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const chart = useRef<Chart | null>(null);
  const [theme] = useTheme();

  useEffect(() => {
    const cfg = build(theme);
    if (!chart.current) {
      if (!ref.current) return;
      chart.current = new Chart(ref.current, cfg);
    } else {
      const c = chart.current;
      c.data.labels = cfg.data.labels;
      cfg.data.datasets.forEach((d, i) => { if (c.data.datasets[i]) Object.assign(c.data.datasets[i], d); else c.data.datasets.push(d); });
      c.data.datasets.length = cfg.data.datasets.length;
      c.options = { ...c.options, ...cfg.options } as typeof c.options;
      c.update();
    }
  });

  useEffect(() => () => { chart.current?.destroy(); chart.current = null; }, []);
  return <canvas ref={ref} className={className} />;
}
