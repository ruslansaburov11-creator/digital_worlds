// "Сегодня" has no storage of its own (just like in the Google Sheets app): it is a read-only aggregate over HABITS and TASKS.
// Pure functions ported from TodayService.gs; tests/todayStats.test.mjs runs the ORIGINAL .gs functions and these on the same data.
import { computeStats as habitStats, type Completions } from "./habitStats.ts";
import { displayStatus, daysLeft, PRIORITIES, type Task } from "./taskStats.ts";

export const WEEKDAYS = ["Воскресенье", "Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота"];
export const MONTH_GENITIVE = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

export function greetingForHour(hour: number): string {
  if (hour < 5) return "Доброй ночи";
  if (hour < 12) return "Доброе утро";
  if (hour < 18) return "Добрый день";
  return "Добрый вечер";
}

export function dateInfo(now: Date): { iso: string; label: string; greeting: string } {
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    iso: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    label: `${WEEKDAYS[now.getDay()]}, ${now.getDate()} ${MONTH_GENITIVE[now.getMonth()]}`,
    greeting: `${greetingForHour(now.getHours())} 👋`,
  };
}

export interface HabitInput { habit_id: string; emoji: string; name: string; target: number }
export interface TodayHabit { id: string; emoji: string; name: string; completedToday: boolean; currentStreak: number }
export interface HabitSummary { total: number; completed: number; progress: number; bestStreak: number; items: TodayHabit[] }

/** active habits + this month's completions -> today's checklist (the streak is the one of the habit stats, counted back from today) */
export function habitSummary(habits: HabitInput[], completions: Completions, now: Date): HabitSummary {
  const stats = habitStats(habits, completions, now.getFullYear(), now.getMonth() + 1, now);
  const day = now.getDate();
  const items = habits.map((h) => ({
    id: h.habit_id, emoji: h.emoji, name: h.name,
    completedToday: !!completions[h.habit_id]?.has(day),
    currentStreak: stats.habits[h.habit_id]?.currentStreak ?? 0,
  }));
  const completed = items.filter((i) => i.completedToday).length;
  return {
    total: items.length, completed,
    progress: items.length > 0 ? Math.round((completed / items.length) * 100) : 0,
    bestStreak: items.reduce((m, i) => Math.max(m, i.currentStreak), 0),
    items,
  };
}

export interface TodayTask { taskId: string; title: string; priority: string; completed: boolean; dueDate: string; displayStatus: string; daysLeft: number | null }
export interface TaskSummary {
  dueToday: { total: number; completed: number; items: TodayTask[] };
  overdue: { total: number; items: TodayTask[] };
  focus: TodayTask[];
}

/** tasks due today / overdue, and the five-item "focus" feed in the old tier order */
export function taskSummary(tasks: Task[], today: string): TaskSummary {
  const dueToday: TodayTask[] = [];
  const overdue: TodayTask[] = [];
  for (const t of tasks) {
    const ds = displayStatus(t, today);
    const item: TodayTask = { taskId: t.task_id, title: t.title, priority: t.priority, completed: t.completed, dueDate: t.due_date ?? "", displayStatus: ds, daysLeft: daysLeft(t, today) };
    if (t.due_date === today) dueToday.push(item);
    else if (ds === "Просрочено") overdue.push(item);
  }
  const rank = (p: string) => { const i = (PRIORITIES as readonly string[]).indexOf(p); return i === -1 ? PRIORITIES.length : i; };
  const byPriorityThenDue = (a: TodayTask, b: TodayTask) => { const d = rank(a.priority) - rank(b.priority); return d !== 0 ? d : a.dueDate.localeCompare(b.dueDate); };
  dueToday.sort(byPriorityThenDue);
  overdue.sort(byPriorityThenDue);
  const completedToday = dueToday.filter((t) => t.completed).length;
  const isHigh = (t: TodayTask) => t.priority === "Критический" || t.priority === "Высокий";
  const focus = [
    ...overdue.filter((t) => t.priority === "Критический"),
    ...overdue.filter((t) => t.priority === "Высокий"),
    ...overdue.filter((t) => !isHigh(t)),
    ...dueToday.filter((t) => !t.completed && t.priority === "Критический"),
    ...dueToday.filter((t) => !t.completed && t.priority === "Высокий"),
    ...dueToday.filter((t) => !t.completed && !isHigh(t)),
  ].slice(0, 5);
  return { dueToday: { total: dueToday.length, completed: completedToday, items: dueToday }, overdue: { total: overdue.length, items: overdue.slice(0, 5) }, focus };
}

export interface DaySummary { completed: number; total: number; progress: number; dayComplete: boolean }

/** habits.total + tasks due today (overdue is a separate bucket and is never added to the denominator) */
export function daySummary(habits: HabitSummary | null, tasks: TaskSummary | null): DaySummary {
  const completed = (habits ? habits.completed : 0) + (tasks ? tasks.dueToday.completed : 0);
  const total = (habits ? habits.total : 0) + (tasks ? tasks.dueToday.total : 0);
  const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
  // "День закрыт" needs at least one real item today and every one of them done (an empty day is not a finished day)
  const dayComplete = total > 0
    && (!habits || habits.total === 0 || habits.completed === habits.total)
    && (!tasks || tasks.dueToday.total === 0 || tasks.dueToday.completed === tasks.dueToday.total);
  return { completed, total, progress, dayComplete };
}
