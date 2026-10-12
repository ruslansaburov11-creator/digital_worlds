// The date rules of a task, checked in the form BEFORE anything is sent (the database enforces the same rules for direct requests,
// see migration 20261013100000_task_date_rules.sql). Pure functions: dates are "YYYY-MM-DD" strings, today is passed in.
export const MIN_DATE = "2020-01-01";
const YEARS_AHEAD = 10;

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
export const maxDate = (today: string) => `${Number(today.slice(0, 4)) + YEARS_AHEAD}${today.slice(4)}`;

export interface TaskDateInput { start: string; due: string }
export interface TaskDateContext {
  today: string;
  /** null for a new task; for an edited one the dates it had before (an old overdue deadline may stay as it is) */
  original: { start: string | null; due: string | null } | null;
}
export interface TaskDateErrors { start?: string; due?: string }

export function validateTaskDates(v: TaskDateInput, ctx: TaskDateContext): TaskDateErrors {
  const e: TaskDateErrors = {};
  const max = maxDate(ctx.today);
  if (v.start) {
    if (!isDate(v.start)) e.start = "Введите корректную дату.";
    else if (v.start < MIN_DATE) e.start = "Дата начала не может быть раньше 2020 года.";
    else if (v.start > max) e.start = "Дата начала слишком далеко в будущем.";
  }
  if (v.due) {
    if (!isDate(v.due)) e.due = "Введите корректную дату.";
    else if (v.due > max) e.due = "Дедлайн слишком далеко в будущем.";
    else if (v.due < MIN_DATE) e.due = "Дедлайн не может быть раньше 2020 года.";
    else if (v.start && !e.start && v.due < v.start) e.due = "Дедлайн не может быть раньше даты начала.";
    else if (v.due < ctx.today && (!ctx.original || v.due !== ctx.original.due)) e.due = "Нельзя установить дедлайн в прошлом.";
  }
  return e;
}

/** a reminder moment in the past would never fire; an unchanged old one is left alone */
export function validateReminder(enabled: boolean, atLocal: string, before: string, hasDue: boolean, nowMs: number, originalAt: string): { at?: string; before?: string } {
  const e: { at?: string; before?: string } = {};
  if (!enabled) return e;
  if (atLocal) {
    const t = new Date(atLocal).getTime();
    if (Number.isNaN(t)) e.at = "Введите корректные дату и время.";
    else if (t < nowMs && atLocal !== originalAt) e.at = "Это время уже прошло.";
  }
  if (before !== "" && !hasDue) e.before = "Сначала укажите дедлайн задачи.";
  if (!atLocal && before === "") e.at = "Укажите время напоминания или выберите напоминание перед дедлайном.";
  return e;
}
