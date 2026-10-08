// Pure statistics of the habit grid. A port of StatsService.gs of the Google Sheets app: same rules, same numbers.
export interface HabitLike {
  habit_id: string;
  target: number;
}

/** habit id -> set of days of the month (1..31) that are done */
export type Completions = Record<string, ReadonlySet<number>>;

export interface HabitStat {
  completed: number;
  possible: number;
  percent: number;
  currentStreak: number;
  bestStreak: number;
}

export interface MonthStats {
  daysInMonth: number;
  asOfDay: number;
  kpi: { done: number; remaining: number; days: number; progress: number };
  habits: Record<string, HabitStat>;
  daily: Array<{ day: number; count: number; percent: number | null; inMonth: boolean }>;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function computeStats(habits: HabitLike[], completions: Completions, year: number, month: number, today: Date = new Date()): MonthStats {
  const dim = daysInMonth(year, month);
  const ty = today.getFullYear(), tm = today.getMonth() + 1, td = today.getDate();
  const isCurrent = year === ty && month === tm;
  const isFuture = year > ty || (year === ty && month > tm);
  const asOfDay = isFuture ? 0 : isCurrent ? td : dim;

  const out: Record<string, HabitStat> = {};
  let totalDone = 0;
  for (const h of habits) {
    const done = completions[h.habit_id] ?? new Set<number>();
    let completed = 0;
    for (let d = 1; d <= dim; d++) if (done.has(d)) completed++;
    const possible = h.target > 0 ? h.target : dim;
    const percent = possible > 0 ? Math.min(100, Math.round((completed / possible) * 100)) : 0;
    let currentStreak = 0;
    for (let d = asOfDay; d >= 1 && done.has(d); d--) currentStreak++;
    let bestStreak = 0, run = 0;
    for (let d = 1; d <= dim; d++) {
      if (done.has(d)) { run++; if (run > bestStreak) bestStreak = run; } else run = 0;
    }
    out[h.habit_id] = { completed, possible, percent, currentStreak, bestStreak };
    totalDone += completed;
  }
  const cells = habits.length * dim;
  const daily: MonthStats["daily"] = [];
  for (let d = 1; d <= 31; d++) {
    if (d > dim) { daily.push({ day: d, count: 0, percent: null, inMonth: false }); continue; }
    let count = 0;
    for (const h of habits) if ((completions[h.habit_id] ?? new Set<number>()).has(d)) count++;
    daily.push({ day: d, count, percent: habits.length ? Math.round((count / habits.length) * 100) : 0, inMonth: true });
  }
  return {
    daysInMonth: dim,
    asOfDay,
    kpi: { done: totalDone, remaining: Math.max(0, cells - totalDone), days: dim, progress: cells ? Math.round((totalDone / cells) * 100) : 0 },
    habits: out,
    daily,
  };
}
