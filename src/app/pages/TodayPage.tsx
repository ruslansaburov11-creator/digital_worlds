import { useFreshness } from "../useFreshness";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { dateKey, addHabit, HabitsError, loadHabits, loadMonthLogs, setDone, type HabitInput } from "../../lib/habitsApi";
import { addTask, loadTasks, ModuleError, setTaskStatus, type TaskInput } from "../../lib/tasksApi";
import type { Task } from "../../lib/taskStats";
import { dateInfo, daySummary, habitSummary, taskSummary } from "../../lib/todayStats";
import type { Completions } from "../../lib/habitStats";
import { useAccess } from "../access";
import { ModulePage } from "../ModulePage";
import { Link } from "../router";
import { useOpenLocked } from "../Shell";
import { Skeleton, useToast } from "../ui";
import { HabitModal } from "./HabitsPage";
import { TaskModal } from "./TasksPage";

// TODAY: the original Habit Flow "Сегодня" screen — greeting + date, 4 KPI cards, today's habits and tasks, overdue/important, activity.

interface HabitRow { habit_id: string; emoji: string; name: string; target: number; sort_order: number; active: boolean; reminder_enabled?: boolean; reminder_time?: string | null; reminder_days?: number[] }
const PRIORITY_CHIP: Record<string, string> = { "Критический": "tk-chip-priority-critical", "Высокий": "tk-chip-priority-high", "Средний": "tk-chip-priority-medium", "Низкий": "tk-chip-priority-low", "Очень низкий": "tk-chip-priority-verylow", "Без приоритета": "tk-chip-priority-none" };
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function TodayPage() {
  return <ModulePage id="TODAY">{() => <TodayView />}</ModulePage>;
}

function PriorityChip({ p }: { p: string }) {
  return <span className={`tk-chip ${PRIORITY_CHIP[p] ?? "tk-chip-priority-none"}`}><span className="tk-chip-dot" />{p}</span>;
}

function TodayView() {
  const toast = useToast();
  const { has } = useAccess();
  const openLocked = useOpenLocked();
  const canHabits = has?.HABITS === true;
  const canTasks = has?.TASKS === true;
  const [now] = useState(() => new Date());
  const [habits, setHabits] = useState<HabitRow[]>([]);
  const [logs, setLogsState] = useState<Completions>({});
  const [tasks, setTasksState] = useState<Task[]>([]);
  const logsRef = useRef<Completions>(logs);   // freshest state, readable synchronously: two quick clicks must not overwrite each other
  const tasksRef = useRef<Task[]>(tasks);
  const setLogs = (l: Completions) => { logsRef.current = l; setLogsState(l); };
  const setTasks = (t: Task[]) => { tasksRef.current = t; setTasksState(t); };
  const fresh = useFreshness();
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState<Record<string, true>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [adding, setAdding] = useState<"habit" | "task" | null>(null);
  const [busy, setBusy] = useState(false);
  const info = dateInfo(now);
  const day = now.getDate();

  const fail = useCallback((e: unknown) => {
    if ((e instanceof ModuleError || e instanceof HabitsError) && e.kind === "no_access") return;   // the module is simply not part of this purchase
    toast(e instanceof Error ? e.message : "Не получилось загрузить.", true);
  }, [toast]);

  const load = useCallback(async () => {
    const isFresh = fresh.begin();
    try {
      const [h, l, t] = await Promise.all([
        canHabits ? loadHabits() : Promise.resolve([] as HabitRow[]),
        canHabits ? loadMonthLogs(now.getFullYear(), now.getMonth() + 1) : Promise.resolve({} as Completions),
        canTasks ? loadTasks() : Promise.resolve([] as Task[]),
      ]);
      if (!isFresh()) return;
      setHabits(h.filter((x) => x.active));
      setLogs(l);
      setTasks(t);
    } catch (e) { fail(e); } finally { setLoaded(true); }
  }, [now, fail, canHabits, canTasks, fresh]);
  useEffect(() => { void load(); }, [load]);

  const hs = useMemo(() => (canHabits ? habitSummary(habits, logs, now) : null), [canHabits, habits, logs, now]);
  const ts = useMemo(() => (canTasks ? taskSummary(tasks, info.iso) : null), [canTasks, tasks, info.iso]);
  const sum = daySummary(hs, ts);

  // today's upcoming reminders, read from the habits / tasks themselves (no second copy of anything); finished items never appear
  const reminders = useMemo(() => {
    const out: Array<{ key: string; time: string; text: string; icon: string }> = [];
    const isoDow = ((now.getDay() + 6) % 7) + 1;
    const pad = (n: number) => String(n).padStart(2, "0");
    const nowHM = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    if (canHabits) {
      for (const h of habits) {
        const done = logs[h.habit_id];
        if (!h.reminder_enabled || !h.reminder_time || !(h.reminder_days ?? []).includes(isoDow) || done?.has(day)) continue;
        if (h.target > 0 && (done?.size ?? 0) >= h.target) continue;
        out.push({ key: `h${h.habit_id}`, time: h.reminder_time.slice(0, 5), text: `${h.emoji} ${h.name}`, icon: "🔔" });
      }
    }
    if (canTasks) {
      for (const t of tasks) {
        if (!t.reminder_enabled || t.completed) continue;
        if (t.reminder_at) {
          const d = new Date(t.reminder_at);
          if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()) out.push({ key: `ta${t.task_id}`, time: `${pad(d.getHours())}:${pad(d.getMinutes())}`, text: t.title, icon: "📋" });
        }
        if (t.reminder_before_days !== null && t.reminder_before_days !== undefined && t.due_date) {
          const [y, m, dd] = t.due_date.split("-").map(Number);
          const at = new Date(y, m - 1, dd - t.reminder_before_days);
          if (at.getFullYear() === now.getFullYear() && at.getMonth() === now.getMonth() && at.getDate() === now.getDate()) out.push({ key: `tb${t.task_id}`, time: "09:00", text: t.title, icon: "📋" });
        }
      }
    }
    return out.filter((r) => r.time >= nowHM).sort((a, b) => a.time.localeCompare(b.time)).slice(0, 6);
  }, [now, day, canHabits, canTasks, habits, tasks, logs]);

  const mark = (key: string, on: boolean) => (on ? setPending((p) => ({ ...p, [key]: true })) : setPending((p) => { const { [key]: _d, ...r } = p; void _d; return r; }));

  async function toggleHabit(id: string, done: boolean) {
    fresh.edit();
    const next = new Set(logsRef.current[id] ?? []);
    if (done) next.add(day); else next.delete(day);
    setLogs({ ...logsRef.current, [id]: next });
    mark(id, true); setFailed((f) => { const { [id]: _d, ...r } = f; void _d; return r; });
    try { await setDone(id, dateKey(now.getFullYear(), now.getMonth() + 1, day), done); } catch (e) {
      const back = new Set(logsRef.current[id] ?? []);
      if (done) back.delete(day); else back.add(day);
      setLogs({ ...logsRef.current, [id]: back });
      setFailed((f) => ({ ...f, [id]: true }));
      fail(e);
    } finally { mark(id, false); }
  }
  async function toggleTask(taskId: string, completed: boolean) {
    fresh.edit();
    const before = tasksRef.current.find((t) => t.task_id === taskId);
    setTasks(tasksRef.current.map((t) => t.task_id !== taskId ? t : completed ? { ...t, status: "Завершено", completed: true } : { ...t, status: "Не начато", completed: false }));
    mark(taskId, true); setFailed((f) => { const { [taskId]: _d, ...r } = f; void _d; return r; });
    try { await setTaskStatus(taskId, completed ? "Завершено" : "Не начато"); void load(); } catch (e) {
      if (before) setTasks(tasksRef.current.map((t) => (t.task_id === taskId ? before : t)));
      setFailed((f) => ({ ...f, [taskId]: true }));
      fail(e);
    } finally { mark(taskId, false); }
  }
  async function saveHabit(input: HabitInput) {
    setBusy(true);
    try { await addHabit(input, habits.reduce((m, h) => Math.max(m, h.sort_order), 0) + 1); await load(); setAdding(null); toast("Сохранено"); } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function saveTask(input: TaskInput) {
    setBusy(true);
    try { await addTask(input, tasks.reduce((m, t) => Math.max(m, t.sort_order), 0) + 1); await load(); setAdding(null); toast("Сохранено"); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  if (!loaded) return <Skeleton />;

  const locked = (id: "HABITS" | "TASKS", title: string, text: string) => (
    <div className="td-locked">
      <div className="td-locked-icon">🔒</div>
      <div className="td-locked-title">{title}</div>
      <div className="td-locked-text">{text}</div>
      <button className="btn-secondary" type="button" onClick={() => openLocked(id)}>Подробнее</button>
    </div>
  );

  return (
    <div className="dashboard-content">
      <section className="panel td-header-panel">
        <div>
          <div className="td-greeting">{info.greeting}</div>
          <div className="td-subtitle">Вот что запланировано на сегодня</div>
        </div>
        <div className="td-date">{info.label}</div>
      </section>

      <section className="td-kpi-row">
        <div className="td-kpi-card td-kpi-pink"><div className="td-kpi-label">ПРИВЫЧКИ</div><div className="td-kpi-value">{hs ? `${hs.completed} / ${hs.total}` : "—"}</div><div className="td-kpi-sub">Выполнено сегодня</div></div>
        <div className="td-kpi-card td-kpi-blue"><div className="td-kpi-label">ЗАДАЧИ</div><div className="td-kpi-value">{ts ? `${ts.dueToday.completed} / ${ts.dueToday.total}` : "—"}</div><div className="td-kpi-sub">Выполнено сегодня</div></div>
        <div className="td-kpi-card td-kpi-amber"><div className="td-kpi-label">СЕРИЯ</div><div className="td-kpi-value">🔥 {hs ? hs.bestStreak : 0}</div><div className="td-kpi-sub">Лучшая серия</div></div>
        <div className="td-kpi-card td-kpi-mint"><div className="td-kpi-label">ПРОГРЕСС ДНЯ</div><div className="td-kpi-value">{sum.progress}%</div></div>
      </section>

      {sum.dayComplete && (
        <div className="panel td-day-complete">
          <div className="td-day-complete-emoji">✨</div>
          <div className="td-day-complete-title">День закрыт</div>
          <div className="td-day-complete-text">Все привычки и задачи на сегодня выполнены.</div>
        </div>
      )}

      <section className="td-main-row">
        <div className="panel td-card">
          <div className="td-card-header">
            <div className="panel-title">ПРИВЫЧКИ НА СЕГОДНЯ</div>
            {canHabits && <button className="td-add-btn" type="button" onClick={() => setAdding("habit")}>+ Привычка</button>}
          </div>
          {!hs ? locked("HABITS", "Привычки", "Откройте Habit Tracker, чтобы видеть привычки на сегодня.") : hs.items.length === 0 ? (
            <div className="empty-state"><div className="empty-emoji">✨</div><div>Все привычки на сегодня выполнены</div></div>
          ) : (
            <div className="td-list">
              {hs.items.map((h) => (
                <div key={h.id} className={`td-row${pending[h.id] ? " td-row-pending" : ""}${failed[h.id] ? " td-row-failed" : ""}`}>
                  <button className={`tk-check${h.completedToday ? " tk-checked" : ""}`} type="button" aria-label={h.name} aria-pressed={h.completedToday} onClick={() => toggleHabit(h.id, !h.completedToday)}>{h.completedToday ? "✓" : ""}</button>
                  <div className={`td-row-label${h.completedToday ? " td-row-done" : ""}`}>{h.emoji} {h.name}</div>
                  {h.currentStreak > 0 && <div className="td-row-streak">🔥 {h.currentStreak}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel td-card">
          <div className="td-card-header">
            <div className="panel-title">ЗАДАЧИ НА СЕГОДНЯ</div>
            {canTasks && <button className="td-add-btn" type="button" onClick={() => setAdding("task")}>+ Быстрая задача</button>}
          </div>
          {!ts ? locked("TASKS", "Задачи", "Откройте Task Tracker, чтобы видеть задачи на сегодня.") : ts.dueToday.items.length === 0 ? (
            <div className="empty-state"><div className="empty-emoji">🎉</div><div>На сегодня задач нет</div></div>
          ) : (
            <div className="td-list">
              {ts.dueToday.items.map((t) => (
                <div key={t.taskId} className={`td-row${pending[t.taskId] ? " td-row-pending" : ""}${failed[t.taskId] ? " td-row-failed" : ""}`}>
                  <button className={`tk-check${t.completed ? " tk-checked" : ""}`} type="button" aria-label={t.title} aria-pressed={t.completed} onClick={() => toggleTask(t.taskId, !t.completed)}>{t.completed ? "✓" : ""}</button>
                  <div className="td-row-text-block"><div className={`td-row-label${t.completed ? " td-row-done" : ""}`}>{t.title}</div></div>
                  <PriorityChip p={t.priority} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="td-main-row">
        <div className="panel td-card">
          <div className="td-card-header">
            <div className="panel-title">⚠ ПРОСРОЧЕНО / ВАЖНО</div>
            {ts && ts.overdue.total > 0 && <Link to="/tasks?filter=overdue" className="td-link-btn">Показать все →</Link>}
          </div>
          {!ts ? <div className="empty-state"><div>🔒 Задачи недоступны</div></div> : ts.focus.length === 0 ? (
            <div className="empty-state"><div>Просроченного и срочного нет</div></div>
          ) : (
            <div className="td-list">
              {ts.focus.map((t) => (
                <div key={t.taskId} className="td-focus-row">
                  <div className="td-row-text-block">
                    <div className="td-row-label">{t.title}</div>
                    <div className="td-focus-meta">{t.displayStatus === "Просрочено" ? `Просрочено${t.dueDate ? ` · ${t.dueDate}` : ""}` : `до ${t.dueDate}`}</div>
                  </div>
                  <PriorityChip p={t.priority} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="panel td-card">
          <div className="panel-title">АКТИВНОСТЬ</div>
          <div className="td-progress-block">
            <div className="td-progress-row-label">Сегодня <span>{sum.progress}%</span></div>
            <div className="td-progress-track"><div className="td-progress-fill" style={{ width: `${sum.progress}%` }} /></div>
          </div>
          <div className="td-mini-activity">
            {hs && <MiniBar label="Привычки" p={hs.progress} />}
            {ts && <MiniBar label="Задачи" p={pct(ts.dueToday.completed, ts.dueToday.total)} />}
          </div>
        </div>
      </section>

      {reminders.length > 0 && (
        <section className="panel td-card td-reminders">
          <div className="td-card-header">
            <div className="panel-title">БЛИЖАЙШИЕ НАПОМИНАНИЯ</div>
            <Link to="/account" className="td-link-btn">Настроить →</Link>
          </div>
          <div className="td-list">
            {reminders.map((r) => <div key={r.key} className="td-remind"><span className="td-remind-time">{r.time}</span><span>{r.icon} {r.text}</span></div>)}
          </div>
        </section>
      )}

      {adding === "habit" && <HabitModal habit={null} busy={busy} onClose={() => setAdding(null)} onSave={saveHabit} />}
      {adding === "task" && <TaskModal task={null} busy={busy} defaultDue={info.iso} title="Новая задача" onClose={() => setAdding(null)} onSave={saveTask} />}
    </div>
  );
}

function MiniBar({ label, p }: { label: string; p: number }) {
  return (
    <div className="td-mini-bar-row">
      <div className="td-mini-bar-label">{label} {p}%</div>
      <div className="td-mini-bar-track"><div className="td-mini-bar-fill" style={{ width: `${p}%` }} /></div>
    </div>
  );
}
