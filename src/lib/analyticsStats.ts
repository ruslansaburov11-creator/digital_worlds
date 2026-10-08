// "Аналитика" has no storage of its own (like in the Google Sheets app): a read-only aggregate over HABITS, TASKS and FINANCE.
// Pure functions ported from AnalyticsService.gs; tests/analyticsStats.test.mjs runs the ORIGINAL .gs functions and these on the same data.
import { displayStatus, type Task } from "./taskStats.ts";
import { expensesByCategory, sumByType, type Category, type CategoryTotal, type Tx } from "./financeStats.ts";

export type PeriodKey = "7d" | "30d" | "90d" | "year";
export const PERIOD_DAYS: Record<string, number> = { "7d": 7, "30d": 30, "90d": 90 };
export const PERIODS: Array<{ key: PeriodKey; label: string }> = [
  { key: "7d", label: "7 дней" }, { key: "30d", label: "30 дней" }, { key: "90d", label: "90 дней" }, { key: "year", label: "Этот год" },
];

const pad = (n: number) => String(n).padStart(2, "0");
const isoFromDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addDays(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  return isoFromDate(new Date(y, m - 1, d + delta));
}
export function daysBetweenInclusive(startIso: string, endIso: string): number {
  const [ay, am, ad] = startIso.split("-").map(Number), [by, bm, bd] = endIso.split("-").map(Number);
  return Math.round((new Date(by, bm - 1, bd).getTime() - new Date(ay, am - 1, ad).getTime()) / 86400000) + 1;
}
export const formatDateFull = (iso: string) => { const p = iso.split("-"); return `${p[2]}.${p[1]}.${p[0]}`; };
export const formatDateShort = (iso: string) => {
  if (/^\d{4}-\d{2}$/.test(iso)) { const p = iso.split("-"); return `${p[1]}.${p[0].substring(2)}`; }
  const p = iso.split("-");
  return `${p[2]}.${p[1]}`;
};

/** a UTC timestamp -> the person's local calendar day (a task completed at 01:30 counts on that day, not on the previous UTC one) */
export function localDateOf(ts: string | null): string {
  if (!ts) return "";
  const dt = new Date(ts);
  if (isNaN(dt.getTime())) return "";
  return isoFromDate(dt);
}

export interface Period { key: string; offset: number; startIso: string; endIso: string; isCurrent: boolean; label: string }

/** offset 0 = the latest window ending today (for "year": this year up to today, never future days); negative offsets step back by whole periods */
export function resolvePeriod(periodKey: string, offset: number, todayIso: string): Period {
  const [ty] = todayIso.split("-").map(Number);
  offset = Math.trunc(offset) || 0;
  if (offset < -2000) offset = -2000;
  if (periodKey === "year") {
    let year = ty + offset;
    if (year > ty) year = ty;
    if (year < 2000) year = 2000;
    const isCurrentYear = year === ty;
    return { key: "year", offset: year - ty, startIso: `${year}-01-01`, endIso: isCurrentYear ? todayIso : `${year}-12-31`, isCurrent: isCurrentYear, label: String(year) };
  }
  const lengthDays = PERIOD_DAYS[periodKey] || PERIOD_DAYS["30d"];
  let endIso = addDays(todayIso, offset * lengthDays);
  if (endIso > todayIso) endIso = todayIso;
  const startIso = addDays(endIso, -(lengthDays - 1));
  return { key: periodKey, offset, startIso, endIso, isCurrent: endIso === todayIso, label: `${formatDateFull(startIso)} – ${formatDateFull(endIso)}` };
}

/** same LENGTH as the viewed period, ending the day before it starts (honest even for a partial current year) */
export function previousComparablePeriod(p: Period) {
  const lengthDays = daysBetweenInclusive(p.startIso, p.endIso);
  const endIso = addDays(p.startIso, -1);
  return { startIso: addDays(endIso, -(lengthDays - 1)), endIso, lengthDays };
}

export function isoDaysInRange(startIso: string, endIso: string): string[] {
  const out: string[] = [];
  let cur = startIso, guard = 0;
  while (cur <= endIso && guard < 400) { out.push(cur); cur = addDays(cur, 1); guard++; }
  return out;
}

export function monthsInRange(startIso: string, endIso: string): Array<{ y: number; m: number; key: string }> {
  const out: Array<{ y: number; m: number; key: string }> = [];
  const seen: Record<string, boolean> = {};
  let cur = startIso, guard = 0;
  while (cur <= endIso && guard < 14) {
    const [y, m] = cur.split("-").map(Number);
    const key = `${y}-${m}`;
    if (!seen[key]) { seen[key] = true; out.push({ y, m, key }); }
    cur = isoFromDate(new Date(y, m, 1));
    guard++;
  }
  return out;
}

/** null (never NaN / a fake 0) when either side of a comparison is unavailable */
export const delta = (cur: number | null, prev: number | null) => (cur === null || prev === null ? null : cur - prev);

// ---------------- habits
export interface HabitIn { habit_id: string; emoji: string; name: string; created_at: string }
export interface DailyHabit { date: string; percent: number | null; count: number; total: number }
export interface PerHabit { id: string; emoji: string; name: string; completedCount: number; possibleCount: number; percent: number | null }
export interface HabitsAgg {
  habitsCount: number;
  kpi: { percent: number | null; completedCount: number; possibleCount: number };
  daily: DailyHabit[];
  dailyMap: Record<string, DailyHabit>;
  perHabit: PerHabit[];
  mostRegular: PerHabit[];
  leastRegular: PerHabit[];
}

/** `done`: habit id -> set of ISO dates done. A habit only "exists" from the day it was created (earlier days are not misses). */
export function buildHabitsAgg(habits: HabitIn[], done: Record<string, ReadonlySet<string>>, startIso: string, endIso: string, filterHabitId?: string): HabitsAgg {
  const days = isoDaysInRange(startIso, endIso);
  if (!habits.length) {
    const daily = days.map((d) => ({ date: d, percent: null, count: 0, total: 0 }));
    return { habitsCount: 0, kpi: { percent: null, completedCount: 0, possibleCount: 0 }, daily, dailyMap: {}, perHabit: [], mostRegular: [], leastRegular: [] };
  }
  const completedOn = (id: string, day: string) => !!done[id]?.has(day);
  const firstDay: Record<string, string> = {};
  for (const h of habits) {
    let start = localDateOf(h.created_at) || "0000-01-01";
    for (let i = 0; i < days.length && days[i] < start; i++) if (completedOn(h.habit_id, days[i])) { start = days[i]; break; }
    firstDay[h.habit_id] = start;
  }
  const perHabit: PerHabit[] = habits.map((h) => {
    let completedCount = 0, possibleCount = 0;
    for (const d of days) { if (d < firstDay[h.habit_id]) continue; possibleCount++; if (completedOn(h.habit_id, d)) completedCount++; }
    return { id: h.habit_id, emoji: h.emoji, name: h.name, completedCount, possibleCount, percent: possibleCount > 0 ? Math.round((completedCount / possibleCount) * 100) : null };
  });
  const ranked = perHabit.filter((x) => x.percent !== null).sort((a, b) => (b.percent as number) - (a.percent as number));
  const scoped = filterHabitId ? habits.filter((h) => h.habit_id === filterHabitId) : habits;
  const daily: DailyHabit[] = days.map((d) => {
    let count = 0, total = 0;
    for (const h of scoped) { if (d < firstDay[h.habit_id]) continue; total++; if (completedOn(h.habit_id, d)) count++; }
    return { date: d, percent: total > 0 ? Math.round((count / total) * 100) : null, count, total };
  });
  const dailyMap: Record<string, DailyHabit> = {};
  for (const d of daily) dailyMap[d.date] = d;
  let sp = 0, sc = 0;
  for (const h of scoped) { const ph = perHabit.find((x) => x.id === h.habit_id); if (ph) { sp += ph.possibleCount; sc += ph.completedCount; } }
  return {
    habitsCount: scoped.length,
    kpi: { percent: sp > 0 ? Math.round((sc / sp) * 100) : null, completedCount: sc, possibleCount: sp },
    daily, dailyMap, perHabit,
    mostRegular: ranked.slice(0, 5),
    leastRegular: ranked.length > 5 ? ranked.slice(-5).reverse() : [],
  };
}

// ---------------- tasks
export interface TasksAgg {
  kpi: { totalDue: number; completed: number; remaining: number; percent: number | null; completedInPeriod: number; overdueNow: number };
  daily: Array<{ date: string; completed: number; created: number }>;
  dueByDayMap: Record<string, Array<{ completed: boolean }>>;
}

export function buildTasksAgg(tasks: Task[], startIso: string, endIso: string, todayIso: string): TasksAgg {
  const withDerived = tasks.map((t) => ({
    completed: t.completed, dueDate: t.due_date ?? "",
    completedDate: t.completed ? localDateOf(t.completed_at) : "", createdDate: localDateOf(t.created_at),
    displayStatus: displayStatus(t, todayIso),
  }));
  const days = isoDaysInRange(startIso, endIso);
  const dueByDayMap: Record<string, Array<{ completed: boolean }>> = {};
  for (const d of days) dueByDayMap[d] = [];
  for (const t of withDerived) if (t.dueDate && Object.prototype.hasOwnProperty.call(dueByDayMap, t.dueDate)) dueByDayMap[t.dueDate].push(t);
  const dueInPeriod = withDerived.filter((t) => t.dueDate && t.dueDate >= startIso && t.dueDate <= endIso);
  const completedInPeriod = withDerived.filter((t) => t.completedDate !== "" && t.completedDate >= startIso && t.completedDate <= endIso);
  const createdInPeriod = withDerived.filter((t) => t.createdDate !== "" && t.createdDate >= startIso && t.createdDate <= endIso);
  const dueCompleted = dueInPeriod.filter((t) => t.completed).length;
  const overdueNow = withDerived.filter((t) => t.displayStatus === "Просрочено").length;
  const completedByDay: Record<string, number> = {}, createdByDay: Record<string, number> = {};
  for (const d of days) { completedByDay[d] = 0; createdByDay[d] = 0; }
  for (const t of completedInPeriod) if (Object.prototype.hasOwnProperty.call(completedByDay, t.completedDate)) completedByDay[t.completedDate]++;
  for (const t of createdInPeriod) if (Object.prototype.hasOwnProperty.call(createdByDay, t.createdDate)) createdByDay[t.createdDate]++;
  return {
    kpi: {
      totalDue: dueInPeriod.length, completed: dueCompleted, remaining: dueInPeriod.length - dueCompleted,
      percent: dueInPeriod.length > 0 ? Math.round((dueCompleted / dueInPeriod.length) * 100) : null,
      completedInPeriod: completedInPeriod.length, overdueNow,
    },
    daily: days.map((d) => ({ date: d, completed: completedByDay[d], created: createdByDay[d] })),
    dueByDayMap,
  };
}

// ---------------- finance
export interface FinanceAgg {
  kpi: { income: number; expenses: number; balanceChange: number };
  byCategory: CategoryTotal[];
  series: Array<{ date: string; income: number; expense: number }>;
  seriesGranularity: "day" | "month";
}

export function buildFinanceAgg(allTx: Tx[], categories: Category[], startIso: string, endIso: string, filterCategoryName?: string): FinanceAgg {
  let periodTx = allTx.filter((t) => t.tx_date && t.tx_date >= startIso && t.tx_date <= endIso);
  if (filterCategoryName) periodTx = periodTx.filter((t) => t.category === filterCategoryName);
  const income = sumByType(periodTx, "income"), expenses = sumByType(periodTx, "expense");
  const byCategory = expensesByCategory(periodTx, categories);
  const days = isoDaysInRange(startIso, endIso);
  const useMonthly = days.length > 45;   // long ranges are grouped by month so the bars stay legible
  let series: FinanceAgg["series"];
  if (useMonthly) {
    const months = monthsInRange(startIso, endIso);
    const byMonth: Record<string, { income: number; expense: number }> = {};
    for (const ym of months) byMonth[ym.key] = { income: 0, expense: 0 };
    for (const t of periodTx) { const p = t.tx_date.split("-"); const key = `${parseInt(p[0], 10)}-${parseInt(p[1], 10)}`; if (byMonth[key]) byMonth[key][t.type] += t.amount; }
    series = months.map((ym) => ({ date: `${ym.y}-${pad(ym.m)}`, income: byMonth[ym.key].income, expense: byMonth[ym.key].expense }));
  } else {
    const byDay: Record<string, { income: number; expense: number }> = {};
    for (const d of days) byDay[d] = { income: 0, expense: 0 };
    for (const t of periodTx) if (byDay[t.tx_date]) byDay[t.tx_date][t.type] += t.amount;
    series = days.map((d) => ({ date: d, income: byDay[d].income, expense: byDay[d].expense }));
  }
  return { kpi: { income, expenses, balanceChange: income - expenses }, byCategory, series, seriesGranularity: useMonthly ? "month" : "day" };
}

// ---------------- combined
export interface CombinedDay { date: string; habitsCompleted: number; habitsTotal: number; tasksCompleted: number; tasksTotal: number; progress: number | null }

export function buildDailyCombined(days: string[], habitsDailyMap: Record<string, DailyHabit>, tasksDueByDay: Record<string, Array<{ completed: boolean }>>): CombinedDay[] {
  return days.map((d) => {
    const hd = habitsDailyMap[d];
    const habitsCompleted = hd ? hd.count : 0, habitsTotal = hd ? hd.total : 0;
    const todays = tasksDueByDay[d] || [];
    const tasksCompleted = todays.filter((t) => t.completed).length, tasksTotal = todays.length;
    const dayTotal = habitsTotal + tasksTotal, dayCompleted = habitsCompleted + tasksCompleted;
    return { date: d, habitsCompleted, habitsTotal, tasksCompleted, tasksTotal, progress: dayTotal > 0 ? Math.round((dayCompleted / dayTotal) * 100) : null };
  });
}

export function buildCumulativeProgress(daily: CombinedDay[]): Array<{ date: string; percent: number | null }> {
  let cc = 0, ct = 0;
  return daily.map((d) => { cc += d.habitsCompleted + d.tasksCompleted; ct += d.habitsTotal + d.tasksTotal; return { date: d.date, percent: ct > 0 ? Math.round((cc / ct) * 100) : null }; });
}

/** every day tied for the highest progress, never a day without data */
export function buildBestDays(daily: CombinedDay[]): Array<{ date: string; progress: number }> {
  const withData = daily.filter((d) => d.progress !== null) as Array<CombinedDay & { progress: number }>;
  if (!withData.length) return [];
  const max = withData.reduce((m, d) => Math.max(m, d.progress), 0);
  return withData.filter((d) => d.progress === max).map((d) => ({ date: d.date, progress: d.progress }));
}
