// Data access of the HABITS module. Straight to the database with the user's own session: the row-level security
// rules decide everything (own rows only, and only with a valid HABITS entitlement). No user id is ever sent.
import { supabase } from "./supabase";
import { pageAll } from "./tasksApi";

export interface Habit {
  habit_id: string;
  emoji: string;
  name: string;
  target: number;
  sort_order: number;
  active: boolean;
  created_at: string;
  /** Smart Reminders: local time of the user's profile time zone, ISO weekdays 1..7 (Mon..Sun) */
  reminder_enabled: boolean;
  reminder_time: string | null;
  reminder_days: number[];
  reminder_repeat_minutes: number | null;
}

export class HabitsError extends Error {
  /** "no_access" = the database refused because the user has no (valid) HABITS entitlement */
  kind: "no_access" | "other";
  constructor(kind: "no_access" | "other", message: string) {
    super(message);
    this.kind = kind;
  }
}

const COLUMNS = "habit_id,emoji,name,target,sort_order,active,created_at,reminder_enabled,reminder_time,reminder_days,reminder_repeat_minutes";
const pad = (n: number) => String(n).padStart(2, "0");
export const dateKey = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function fail(error: { code?: string; message?: string }): never {
  if (error.code === "42501") throw new HabitsError("no_access", "Нет доступа к модулю.");
  if (error.code === "54000") throw new HabitsError("other", "Достигнут предел: не больше 200 привычек.");
  if (error.code === "22023") throw new HabitsError("other", "Нельзя отмечать будущие дни.");
  throw new HabitsError("other", "Не получилось сохранить. Попробуйте ещё раз.");
}

function db() {
  if (!supabase) throw new HabitsError("other", "Сервис временно недоступен.");
  return supabase;
}

export async function loadHabits(): Promise<Habit[]> {
  const { data, error } = await db().from("habits").select(COLUMNS).order("sort_order", { ascending: true }).order("created_at", { ascending: true });
  if (error) fail(error);
  return (data ?? []) as Habit[];
}

/** day numbers (1..31) done in the month, per habit */
export async function loadMonthLogs(year: number, month: number): Promise<Record<string, Set<number>>> {
  const from = dateKey(year, month, 1);
  const to = dateKey(year, month, new Date(year, month, 0).getDate());
  const data = await pageAll<{ habit_id: string; log_date: string }>((a, b) => db().from("habit_logs").select("habit_id,log_date").gte("log_date", from).lte("log_date", to).order("log_date").order("habit_id").range(a, b));
  const out: Record<string, Set<number>> = {};
  for (const row of data) {
    (out[row.habit_id] ??= new Set()).add(Number(row.log_date.slice(8, 10)));
  }
  return out;
}

/** ISO dates done per habit in a date range (the week view can span two months) */
export async function loadLogsBetween(from: string, to: string): Promise<Record<string, Set<string>>> {
  const data = await pageAll<{ habit_id: string; log_date: string }>((a, b) => db().from("habit_logs").select("habit_id,log_date").gte("log_date", from).lte("log_date", to).order("log_date").order("habit_id").range(a, b));
  const out: Record<string, Set<string>> = {};
  for (const row of data) (out[row.habit_id] ??= new Set()).add(row.log_date);
  return out;
}

export async function setDone(habitId: string, date: string, done: boolean): Promise<void> {
  if (done) {
    const { error } = await db().from("habit_logs").upsert({ habit_id: habitId, log_date: date }, { onConflict: "habit_id,log_date", ignoreDuplicates: true });
    if (error) fail(error);
  } else {
    const { error } = await db().from("habit_logs").delete().eq("habit_id", habitId).eq("log_date", date);
    if (error) fail(error);
  }
}

export interface HabitReminderInput {
  reminder_enabled: boolean;
  /** "HH:MM" */
  reminder_time: string | null;
  reminder_days: number[];
  reminder_repeat_minutes: number | null;
}
export interface HabitInput extends Partial<HabitReminderInput> {
  emoji: string;
  name: string;
  target: number;
}

export function cleanReminder(i: Partial<HabitReminderInput>): Partial<HabitReminderInput> {
  if (i.reminder_enabled === undefined) return {};
  const time = i.reminder_time && /^\d{2}:\d{2}/.test(i.reminder_time) ? i.reminder_time.slice(0, 5) : null;
  const days = [...new Set((i.reminder_days ?? []).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))].sort();
  const rep = i.reminder_repeat_minutes && i.reminder_repeat_minutes >= 15 && i.reminder_repeat_minutes <= 720 ? Math.round(i.reminder_repeat_minutes) : null;
  const enabled = !!i.reminder_enabled && !!time && days.length > 0;
  return { reminder_enabled: enabled, reminder_time: time, reminder_days: days.length ? days : [1, 2, 3, 4, 5, 6, 7], reminder_repeat_minutes: rep };
}

export function cleanInput(i: HabitInput): HabitInput {
  const name = i.name.trim().slice(0, 60);
  const emoji = (Array.from(i.emoji.trim()).slice(0, 4).join("") || "⭐").slice(0, 8);
  let target = Math.round(Number(i.target));
  if (!Number.isFinite(target) || target < 0) target = 0;
  if (target > 366) target = 366;
  return { name, emoji, target, ...cleanReminder(i) };
}

export async function addHabit(input: HabitInput, sortOrder: number): Promise<void> {
  const c = cleanInput(input);
  if (!c.name) throw new HabitsError("other", "Введите название привычки.");
  const { error } = await db().from("habits").insert({ ...c, sort_order: Math.min(sortOrder, 100000) });
  if (error) fail(error);
}

export async function updateHabit(id: string, input: HabitInput): Promise<void> {
  const c = cleanInput(input);
  if (!c.name) throw new HabitsError("other", "Введите название привычки.");
  const { error } = await db().from("habits").update(c).eq("habit_id", id);
  if (error) fail(error);
}

export async function setActive(id: string, active: boolean, sortOrder?: number): Promise<void> {
  const patch: { active: boolean; sort_order?: number } = { active };
  if (sortOrder !== undefined) patch.sort_order = Math.min(sortOrder, 100000);
  const { error } = await db().from("habits").update(patch).eq("habit_id", id);
  if (error) fail(error);
}
