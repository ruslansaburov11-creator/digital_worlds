// Data access of the TASKS module. Straight to the database with the user's own session: row-level security decides
// everything (own rows only, and only with a valid TASKS entitlement). No user id is ever sent.
import { supabase } from "./supabase";
import { IMPORTANCE_VALUES, KANBAN_COLUMNS, PRIORITIES, STATUSES, type Task } from "./taskStats";

export class ModuleError extends Error {
  /** "no_access" = the database refused because the entitlement is missing / expired */
  kind: "no_access" | "other";
  constructor(kind: "no_access" | "other", message: string) { super(message); this.kind = kind; }
}

export function fail(error: { code?: string; message?: string }, limitText = "Достигнут предел количества записей."): never {
  // the database date rules (a direct request gets the same answer as the form)
  const m = error.message ?? "";
  if (/before the start/.test(m)) throw new ModuleError("other", "Дедлайн не может быть раньше даты начала.");
  if (/due date is in the past/.test(m)) throw new ModuleError("other", "Нельзя установить дедлайн в прошлом.");
  if (/too far ahead/.test(m)) throw new ModuleError("other", "Дата слишком далеко в будущем (не больше 10 лет).");
  if (error.code === "23514" && /date/.test(m)) throw new ModuleError("other", "Проверьте даты: допустимы годы с 2020 по 2100.");
  if (/failed to fetch|networkerror|network request failed|load failed/i.test(m)) throw new ModuleError("other", "Нет связи с сервером. Проверьте интернет — введённые данные сохранены в форме, повторите попытку.");
  if (error.code === "23514" && /amount/.test(m)) throw new ModuleError("other", "Сумма должна быть больше нуля и меньше 1 000 000 000 000.");
  if (error.code === "23505") throw new ModuleError("other", "Такая запись уже существует.");
  if (error.code === "42501") throw new ModuleError("no_access", "Нет доступа к модулю.");
  if (error.code === "54000") throw new ModuleError("other", limitText);
  throw new ModuleError("other", "Не получилось сохранить. Попробуйте ещё раз.");
}

export function db() {
  if (!supabase) throw new ModuleError("other", "Сервис временно недоступен.");
  return supabase;
}

/** The API returns at most 1000 rows per request: read page after page (with a fixed, unique order) until a page is not full. */
export async function pageAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { code?: string; message?: string } | null }>, max = 200000): Promise<T[]> {
  const size = 1000;
  const out: T[] = [];
  for (let from = 0; from < max; from += size) {
    const { data, error } = await page(from, from + size - 1);
    if (error) fail(error);
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < size) break;
  }
  return out;
}

const COLUMNS = "task_id,title,description,status,priority,owner,start_date,due_date,kanban,importance,completed,completed_at,sort_order,created_at,reminder_enabled,reminder_at,reminder_before_days";

export async function loadTasks(): Promise<Task[]> {
  return pageAll<Task>((a, b) => db().from("tasks").select(COLUMNS).order("sort_order", { ascending: true }).order("created_at", { ascending: true }).order("task_id").range(a, b));
}

export interface TaskInput {
  title: string;
  description: string;
  status: string;
  priority: string;
  owner: string;
  start_date: string;
  due_date: string;
  kanban: string;
  importance: string;
  /** Smart Reminders (optional: callers that do not know about reminders leave them untouched) */
  reminder_enabled?: boolean;
  /** an absolute moment, ISO string */
  reminder_at?: string | null;
  /** remind at 09:00 (the user's time zone) this many days before the deadline; 0 = on the day itself */
  reminder_before_days?: number | null;
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const pick = <T extends string>(v: string, allowed: readonly T[], fallback: T): T => ((allowed as readonly string[]).includes(v) ? (v as T) : fallback);

/** the same clean-up as TK_validateTaskInput_ (the database re-checks everything) */
export function cleanTask(i: TaskInput) {
  const title = i.title.trim().slice(0, 200);
  if (!title) throw new ModuleError("other", "Название задачи не может быть пустым.");
  return {
    title,
    description: i.description.trim().slice(0, 2000),
    status: pick(i.status, STATUSES, "Не начато"),
    priority: pick(i.priority, PRIORITIES, "Средний"),
    owner: i.owner.trim().slice(0, 80),
    start_date: isDate(i.start_date) ? i.start_date : null,
    due_date: isDate(i.due_date) ? i.due_date : null,
    kanban: pick(i.kanban, KANBAN_COLUMNS, "Бэклог"),
    importance: pick(i.importance, IMPORTANCE_VALUES, "Важно"),
    ...cleanTaskReminder(i),
  };
}

function cleanTaskReminder(i: TaskInput) {
  if (i.reminder_enabled === undefined) return {};
  const at = i.reminder_at && !Number.isNaN(Date.parse(i.reminder_at)) ? new Date(i.reminder_at).toISOString() : null;
  const before = i.reminder_before_days !== null && i.reminder_before_days !== undefined && Number.isInteger(i.reminder_before_days) && i.reminder_before_days >= 0 && i.reminder_before_days <= 30 && isDate(i.due_date) ? i.reminder_before_days : null;
  const enabled = !!i.reminder_enabled && (at !== null || before !== null);
  return { reminder_enabled: enabled, reminder_at: at, reminder_before_days: before };
}

export async function addTask(input: TaskInput, sortOrder: number): Promise<void> {
  const { error } = await db().from("tasks").insert({ ...cleanTask(input), sort_order: Math.min(sortOrder, 1000000) });
  if (error) fail(error, "Достигнут предел: не больше 5000 задач.");
}

export async function updateTask(id: string, input: TaskInput): Promise<void> {
  const { error } = await db().from("tasks").update(cleanTask(input)).eq("task_id", id);
  if (error) fail(error);
}

/** the checkbox: completed <=> status "Завершено"; the database sets the completion time and the kanban column */
export async function setTaskStatus(id: string, status: string): Promise<void> {
  const { error } = await db().from("tasks").update({ status: pick(status, STATUSES, "Не начато") }).eq("task_id", id);
  if (error) fail(error);
}

/** "move to another day": only the due date changes (a real change of the task, never a copy) */
export async function setTaskDueDate(id: string, date: string): Promise<void> {
  if (!isDate(date)) throw new ModuleError("other", "Неверная дата.");
  const { error } = await db().from("tasks").update({ due_date: date }).eq("task_id", id);
  if (error) fail(error);
}

export async function deleteTask(id: string): Promise<void> {
  const { error } = await db().from("tasks").delete().eq("task_id", id);
  if (error) fail(error);
}
