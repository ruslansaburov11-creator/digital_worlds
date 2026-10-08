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

const COLUMNS = "task_id,title,description,status,priority,owner,start_date,due_date,kanban,importance,completed,completed_at,sort_order,created_at";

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
  };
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
