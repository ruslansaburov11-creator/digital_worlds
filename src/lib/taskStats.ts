// Task rules ported from TasksService.gs / TasksScripts.html (the Google Sheets app). Pure functions, no I/O.
// The test tests/taskStats.test.mjs runs the ORIGINAL .gs functions and these on the same data and compares the results.

export const STATUSES = ["Не начато", "В работе", "На проверке", "Завершено"] as const;
export const DISPLAY_STATUSES = ["Не начато", "В работе", "На проверке", "Завершено", "Просрочено"] as const;
export const PRIORITIES = ["Критический", "Высокий", "Средний", "Низкий", "Очень низкий", "Без приоритета"] as const;
export const KANBAN_COLUMNS = ["Бэклог", "В работе", "Проверка", "Готово"] as const;
export const IMPORTANCE_VALUES = ["Важно", "Не важно"] as const;

export type Status = (typeof STATUSES)[number];
export type DisplayStatus = (typeof DISPLAY_STATUSES)[number];
export type Priority = (typeof PRIORITIES)[number];

export interface Task {
  task_id: string;
  title: string;
  description: string;
  status: Status;
  priority: Priority;
  owner: string;
  start_date: string | null;
  due_date: string | null;
  kanban: string;
  importance: string;
  completed: boolean;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
  /** Smart Reminders */
  reminder_enabled: boolean;
  reminder_at: string | null;
  reminder_before_days: number | null;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const todayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** whole days (dateStr - today), negative when past; null when either is empty */
export function daysBetween(dateStr: string | null, today: string): number | null {
  if (!dateStr || !today) return null;
  const [ay, am, ad] = dateStr.split("-").map(Number);
  const [by, bm, bd] = today.split("-").map(Number);
  return Math.round((new Date(ay, am - 1, ad).getTime() - new Date(by, bm - 1, bd).getTime()) / 86400000);
}

/** "Просрочено" is only a display value: the real status is never overwritten by a passed due date */
export function displayStatus(t: Pick<Task, "completed" | "status" | "due_date">, today: string): DisplayStatus {
  if (t.completed || t.status === "Завершено") return "Завершено";
  if (t.due_date && t.due_date < today) return "Просрочено";
  return t.status;
}

export function daysLeft(t: Pick<Task, "completed" | "due_date">, today: string): number | null {
  if (t.completed) return null;
  return daysBetween(t.due_date, today);
}

export interface TaskStats {
  kpi: { total: number; active: number; today: number; overdue: number; completed: number };
  statusCounts: Record<string, number>;
  priorityCounts: Record<string, number>;
}

export function computeStats(tasks: Task[], today: string): TaskStats {
  const kpi = { total: tasks.length, active: 0, today: 0, overdue: 0, completed: 0 };
  const statusCounts: Record<string, number> = {};
  for (const s of DISPLAY_STATUSES) statusCounts[s] = 0;
  const priorityCounts: Record<string, number> = {};
  for (const p of PRIORITIES) priorityCounts[p] = 0;
  for (const t of tasks) {
    const ds = displayStatus(t, today);
    statusCounts[ds] = (statusCounts[ds] || 0) + 1;
    priorityCounts[t.priority] = (priorityCounts[t.priority] || 0) + 1;
    if (t.completed) kpi.completed++;
    else {
      kpi.active++;
      if (ds === "Просрочено") kpi.overdue++;
      if (t.due_date === today) kpi.today++;
    }
  }
  return { kpi, statusCounts, priorityCounts };
}

export type Preset = "all" | "active" | "today" | "overdue" | "completed" | "highPriority";
export const FILTERS: Array<{ key: Preset; label: string }> = [
  { key: "all", label: "Все" },
  { key: "active", label: "Активные" },
  { key: "today", label: "Сегодня" },
  { key: "overdue", label: "Просроченные" },
  { key: "completed", label: "Завершённые" },
  { key: "highPriority", label: "Высокий приоритет" },
];

export function matchesPreset(t: Task, preset: Preset, today: string): boolean {
  switch (preset) {
    case "active": return !t.completed;
    case "today": return !t.completed && t.due_date === today;
    case "overdue": return displayStatus(t, today) === "Просрочено";
    case "completed": return t.completed;
    case "highPriority": return t.priority === "Критический" || t.priority === "Высокий";
    default: return true;
  }
}

export type SortKey = "dueDate" | "priority" | "newest" | "oldest";

/** the old list: preset filter + search over title and description, then the chosen sort (stable) */
export function applyFilters(tasks: Task[], opts: { preset: Preset; search: string; sort: SortKey }, today: string): Task[] {
  const search = opts.search.trim().toLowerCase();
  const out = tasks.filter((t) => {
    if (!matchesPreset(t, opts.preset, today)) return false;
    if (search && !`${t.title || ""} ${t.description || ""}`.toLowerCase().includes(search)) return false;
    return true;
  });
  const rank = (p: string) => { const i = (PRIORITIES as readonly string[]).indexOf(p); return i === -1 ? 99 : i; };
  out.sort((a, b) => {
    switch (opts.sort) {
      case "priority": return rank(a.priority) - rank(b.priority);
      case "newest": return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0;
      case "oldest": return a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0;
      default: {
        const ad = a.due_date || "9999-99-99", bd = b.due_date || "9999-99-99";
        return ad < bd ? -1 : ad > bd ? 1 : 0;
      }
    }
  });
  return out;
}

export const STATUS_COLOR: Record<string, string> = {
  "Не начато": "#796F89", "В работе": "#8D6AE6", "На проверке": "#63B3DA", "Завершено": "#59C7A6", "Просрочено": "#D95687",
};
export const PRIORITY_COLOR: Record<string, string> = {
  "Критический": "#D95687", "Высокий": "#D6AA47", "Средний": "#8D6AE6", "Низкий": "#63B3DA", "Очень низкий": "#59C7A6", "Без приоритета": "#796F89",
};
