// "Неделя" has no storage of its own (like in the Google Sheets app): a read-only aggregate + planning layer over HABITS and TASKS.
// Pure functions ported from WeekService.gs; tests/weekStats.test.mjs runs the ORIGINAL .gs functions and these on the same data.
import { displayStatus, daysLeft, type Task } from "./taskStats.ts";
import { MONTH_GENITIVE, type TodayTask } from "./todayStats.ts";

export const WEEKDAY_SHORT = ["ВС", "ПН", "ВТ", "СР", "ЧТ", "ПТ", "СБ"]; // index = Date#getDay()

const pad = (n: number) => String(n).padStart(2, "0");
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export interface WeekDay { y: number; m: number; d: number; iso: string; dow: number; label: string }

/** Monday-anchored 7-day week containing today, shifted by whole weeks. Always Monday..Sunday, crossing month / year edges by plain Date arithmetic. */
export function computeWeekDays(weekOffset: number, now: Date): WeekDay[] {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const jsDow = base.getDay();
  const mondayOffset = jsDow === 0 ? -6 : 1 - jsDow;
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() + mondayOffset + weekOffset * 7);
  const days: WeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    days.push({ y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate(), iso: isoOf(dt), dow: dt.getDay(), label: WEEKDAY_SHORT[dt.getDay()] });
  }
  return days;
}

export function weekLabel(days: WeekDay[]): string {
  const f = days[0], l = days[6];
  if (f.y === l.y && f.m === l.m) return `${f.d} — ${l.d} ${MONTH_GENITIVE[f.m - 1]} ${f.y}`;
  if (f.y === l.y) return `${f.d} ${MONTH_GENITIVE[f.m - 1]} — ${l.d} ${MONTH_GENITIVE[l.m - 1]} ${f.y}`;
  return `${f.d} ${MONTH_GENITIVE[f.m - 1]} ${f.y} — ${l.d} ${MONTH_GENITIVE[l.m - 1]} ${l.y}`;
}

export interface WeekHabit { id: string; emoji: string; name: string; perDay: Array<{ date: string; completed: boolean }>; completed: number; total: number }
export interface WeekHabits { items: WeekHabit[]; completed: number; total: number; progress: number }

/** `done`: habit id -> set of ISO dates that are done (any months) */
export function habitsForWeek(habits: Array<{ habit_id: string; emoji: string; name: string }>, done: Record<string, ReadonlySet<string>>, days: WeekDay[]): WeekHabits {
  const items = habits.map((h) => {
    const perDay = days.map((day) => ({ date: day.iso, completed: !!done[h.habit_id]?.has(day.iso) }));
    return { id: h.habit_id, emoji: h.emoji, name: h.name, perDay, completed: perDay.filter((p) => p.completed).length, total: days.length };
  });
  const completed = items.reduce((s, i) => s + i.completed, 0);
  const total = items.length * days.length;
  return { items, completed, total, progress: total > 0 ? Math.round((completed / total) * 100) : 0 };
}

export interface WeekTasks { items: TodayTask[]; byDay: Record<string, TodayTask[]>; completed: number; total: number; overdue: TodayTask[]; focus: TodayTask[] }

/** at most 5, deduplicated: overdue, then critical / high of the week, then the rest by nearest deadline */
export function buildFocus(overdue: TodayTask[], weekItems: TodayTask[]): TodayTask[] {
  const seen = new Set<string>();
  const focus: TodayTask[] = [];
  const addUnique = (list: TodayTask[]) => { for (const t of list) { if (focus.length >= 5 || seen.has(t.taskId)) continue; seen.add(t.taskId); focus.push(t); } };
  addUnique(overdue);
  addUnique(weekItems.filter((t) => !t.completed && t.priority === "Критический"));
  addUnique(weekItems.filter((t) => !t.completed && t.priority === "Высокий"));
  addUnique(weekItems.filter((t) => !t.completed).sort((a, b) => a.dueDate.localeCompare(b.dueDate)));
  return focus;
}

/** overdue is relative to the REAL today (all tasks), the day breakdown only covers tasks due inside the shown week */
export function tasksForWeek(tasks: Task[], days: WeekDay[], todayIso: string): WeekTasks {
  const all: TodayTask[] = tasks.map((t) => ({
    taskId: t.task_id, title: t.title, priority: t.priority, completed: t.completed, dueDate: t.due_date ?? "",
    displayStatus: displayStatus(t, todayIso), daysLeft: daysLeft(t, todayIso),
  }));
  const start = days[0].iso, end = days[6].iso;
  const items = all.filter((t) => t.dueDate && t.dueDate >= start && t.dueDate <= end);
  const byDay: Record<string, TodayTask[]> = {};
  for (const day of days) byDay[day.iso] = [];
  for (const t of items) byDay[t.dueDate]?.push(t);
  const overdue = all.filter((t) => t.displayStatus === "Просрочено").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return { items, byDay, completed: items.filter((t) => t.completed).length, total: items.length, overdue, focus: buildFocus(overdue, items) };
}

export interface DailyRow { date: string; label: string; tasksTotal: number; tasksCompleted: number; habitsTotal: number; habitsCompleted: number; progress: number }

export function buildDaily(days: WeekDay[], habits: WeekHabits | null, tasks: WeekTasks | null): DailyRow[] {
  return days.map((day) => {
    let habitsTotal = 0, habitsCompleted = 0;
    if (habits) for (const h of habits.items) { const p = h.perDay.find((x) => x.date === day.iso); if (p) { habitsTotal++; if (p.completed) habitsCompleted++; } }
    const todays = tasks?.byDay[day.iso] ?? [];
    const tasksCompleted = todays.filter((t) => t.completed).length;
    const dayTotal = habitsTotal + todays.length, dayCompleted = habitsCompleted + tasksCompleted;
    return { date: day.iso, label: day.label, tasksTotal: todays.length, tasksCompleted, habitsTotal, habitsCompleted, progress: dayTotal > 0 ? Math.round((dayCompleted / dayTotal) * 100) : 0 };
  });
}

/** running completion % through each day; a day with nothing scheduled so far is null, not a fake 0% */
export function buildCumulative(daily: DailyRow[]): Array<number | null> {
  let cc = 0, ct = 0;
  return daily.map((d) => { cc += d.tasksCompleted + d.habitsCompleted; ct += d.tasksTotal + d.habitsTotal; return ct > 0 ? Math.round((cc / ct) * 100) : null; });
}

export interface WeekSummary {
  tasksProgress: number; habitsProgress: number; overallProgress: number;
  tasksCompleted: number; tasksTotal: number; habitsCompleted: number; habitsTotal: number; busiestDay: string | null;
}

export function buildSummary(habits: WeekHabits | null, tasks: WeekTasks | null, daily: DailyRow[]): WeekSummary {
  const tc = tasks ? tasks.completed : 0, tt = tasks ? tasks.total : 0, hc = habits ? habits.completed : 0, ht = habits ? habits.total : 0;
  let busiestDay: string | null = null, busiestLoad = 0;
  for (const d of daily) { const load = d.tasksTotal + d.habitsTotal; if (load > busiestLoad) { busiestLoad = load; busiestDay = d.date; } }
  const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
  return { tasksProgress: pct(tc, tt), habitsProgress: pct(hc, ht), overallProgress: pct(hc + tc, ht + tt), tasksCompleted: tc, tasksTotal: tt, habitsCompleted: hc, habitsTotal: ht, busiestDay };
}
