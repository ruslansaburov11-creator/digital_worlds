import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ModuleGate } from "../components/ModuleGate";
import { callApi } from "../lib/api";
import { addHabit, dateKey, HabitsError, loadHabits, loadMonthLogs, setDone, type HabitInput } from "../lib/habitsApi";
import { addTask, loadTasks, ModuleError, setTaskStatus, type TaskInput } from "../lib/tasksApi";
import { PRIORITY_COLOR, type Task } from "../lib/taskStats";
import { dateInfo, daySummary, habitSummary, taskSummary } from "../lib/todayStats";
import type { Completions } from "../lib/habitStats";
import { HabitForm } from "./HabitsPage";
import { TaskForm } from "./TasksPage";

interface ModuleRow { module_id: string; has_access: boolean }
interface HabitRow { habit_id: string; emoji: string; name: string; target: number; sort_order: number; active: boolean }

export function TodayPage() {
  return (
    <ModuleGate moduleId="TODAY" route="/app/today" productSlug="today" title="Сегодня" wide>
      {() => <TodayView />}
    </ModuleGate>
  );
}

function TodayView() {
  const [now] = useState(() => new Date());
  const [canHabits, setCanHabits] = useState<boolean | null>(null);
  const [canTasks, setCanTasks] = useState<boolean | null>(null);
  const [habits, setHabits] = useState<HabitRow[]>([]);
  const [logs, setLogsState] = useState<Completions>({});
  const [tasks, setTasksState] = useState<Task[]>([]);
  // the freshest state, readable synchronously: two quick clicks must not overwrite each other
  const logsRef = useRef<Completions>(logs);
  const tasksRef = useRef<Task[]>(tasks);
  const setLogs = (l: Completions) => { logsRef.current = l; setLogsState(l); };
  const setTasks = (t: Task[]) => { tasksRef.current = t; setTasksState(t); };
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<"habit" | "task" | null>(null);
  const [busy, setBusy] = useState(false);
  const info = dateInfo(now);
  const day = now.getDate();

  const fail = useCallback((e: unknown) => {
    if ((e instanceof ModuleError || e instanceof HabitsError) && e.kind === "no_access") return;   // the module simply is not part of this purchase
    setError(e instanceof Error ? e.message : "Не получилось загрузить.");
  }, []);

  const load = useCallback(async (access?: { habits: boolean; tasks: boolean }) => {
    try {
      let acc = access;
      if (!acc) {
        const r = await callApi<{ modules: ModuleRow[] }>("user-api", "GET", "/modules");
        acc = {
          habits: !!r.modules.find((m) => m.module_id === "HABITS")?.has_access,
          tasks: !!r.modules.find((m) => m.module_id === "TASKS")?.has_access,
        };
      }
      setCanHabits(acc.habits);
      setCanTasks(acc.tasks);
      const [h, l, t] = await Promise.all([
        acc.habits ? loadHabits() : Promise.resolve([] as HabitRow[]),
        acc.habits ? loadMonthLogs(now.getFullYear(), now.getMonth() + 1) : Promise.resolve({} as Completions),
        acc.tasks ? loadTasks() : Promise.resolve([] as Task[]),
      ]);
      setHabits(h.filter((x) => x.active));
      setLogs(l);
      setTasks(t);
      setError(null);
    } catch (e) {
      fail(e);
    } finally {
      setLoaded(true);
    }
  }, [now, fail]);
  useEffect(() => { void load(); }, [load]);

  const hs = useMemo(() => (canHabits ? habitSummary(habits, logs, now) : null), [canHabits, habits, logs, now]);
  const ts = useMemo(() => (canTasks ? taskSummary(tasks, info.iso) : null), [canTasks, tasks, info.iso]);
  const sum = daySummary(hs, ts);

  async function toggleHabit(id: string, done: boolean) {
    const next = new Set(logsRef.current[id] ?? []);
    if (done) next.add(day); else next.delete(day);
    setLogs({ ...logsRef.current, [id]: next });
    try { await setDone(id, dateKey(now.getFullYear(), now.getMonth() + 1, day), done); } catch (e) {
      const back = new Set(logsRef.current[id] ?? []);
      if (done) back.delete(day); else back.add(day);
      setLogs({ ...logsRef.current, [id]: back });
      fail(e);
    }
  }
  async function toggleTask(taskId: string, completed: boolean) {
    const before = tasksRef.current.find((t) => t.task_id === taskId);
    setTasks(tasksRef.current.map((t) => t.task_id !== taskId ? t : completed ? { ...t, status: "Завершено", completed: true } : { ...t, status: "Не начато", completed: false }));
    try { await setTaskStatus(taskId, completed ? "Завершено" : "Не начато"); void load({ habits: !!canHabits, tasks: !!canTasks }); } catch (e) {
      if (before) setTasks(tasksRef.current.map((t) => (t.task_id === taskId ? before : t)));
      fail(e);
    }
  }
  async function saveHabit(input: HabitInput) {
    setBusy(true);
    try { await addHabit(input, habits.reduce((m, h) => Math.max(m, h.sort_order), 0) + 1); await load({ habits: true, tasks: !!canTasks }); setAdding(null); } catch (e) { fail(e); } finally { setBusy(false); }
  }
  async function saveTask(input: TaskInput) {
    setBusy(true);
    try { await addTask(input, tasks.reduce((m, t) => Math.max(m, t.sort_order), 0) + 1); await load({ habits: !!canHabits, tasks: true }); setAdding(null); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  if (!loaded) return <p className="app-muted">Загружаем…</p>;

  return (
    <>
      <section className="app-card td-head">
        <div>
          <h1>{info.greeting}</h1>
          <p className="app-muted">Вот что запланировано на сегодня</p>
        </div>
        <div className="td-date">{info.label}</div>
      </section>

      {error && <p className="app-error" role="alert" onClick={() => setError(null)}>{error}</p>}

      <div className="kpi-row">
        <div className="app-card kpi"><span>Привычки</span><b>{hs ? `${hs.completed} / ${hs.total}` : "—"}</b><small className="app-muted">Выполнено сегодня</small></div>
        <div className="app-card kpi"><span>Задачи</span><b>{ts ? `${ts.dueToday.completed} / ${ts.dueToday.total}` : "—"}</b><small className="app-muted">Выполнено сегодня</small></div>
        <div className="app-card kpi"><span>Серия</span><b>🔥 {hs ? hs.bestStreak : 0}</b><small className="app-muted">Лучшая серия</small></div>
        <div className="app-card kpi kpi-main"><span>Прогресс дня</span><b>{sum.progress}%</b></div>
      </div>

      {sum.dayComplete && (
        <section className="app-card td-done">
          <div className="td-done-emoji">✨</div>
          <h2>День закрыт</h2>
          <p className="app-muted">Все привычки и задачи на сегодня выполнены.</p>
        </section>
      )}

      <div className="td-grid">
        <section className="app-card">
          <div className="td-card-head"><h2>Привычки на сегодня</h2>{canHabits && <button className="btn" onClick={() => setAdding("habit")}>+ Привычка</button>}</div>
          {!hs ? <Locked title="Привычки" text="Откройте Habit Tracker, чтобы видеть привычки на сегодня." /> : hs.items.length === 0 ? (
            <p className="app-muted td-empty">Привычек пока нет. Добавьте первую.</p>
          ) : (
            <ul className="td-list">
              {hs.items.map((h) => (
                <li key={h.id} className="td-row">
                  <button className={`tk-check ${h.completedToday ? "on" : ""}`} aria-pressed={h.completedToday} aria-label={`${h.name}: ${h.completedToday ? "выполнено" : "не выполнено"}`} onClick={() => toggleHabit(h.id, !h.completedToday)}>{h.completedToday ? "✓" : ""}</button>
                  <span className={h.completedToday ? "td-done-text" : ""}>{h.emoji} {h.name}</span>
                  {h.currentStreak > 0 && <span className="td-streak">🔥 {h.currentStreak}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="app-card">
          <div className="td-card-head"><h2>Задачи на сегодня</h2>{canTasks && <button className="btn" onClick={() => setAdding("task")}>+ Быстрая задача</button>}</div>
          {!ts ? <Locked title="Задачи" text="Откройте Task Tracker, чтобы видеть задачи на сегодня." /> : ts.dueToday.items.length === 0 ? (
            <p className="app-muted td-empty">🎉 На сегодня задач нет</p>
          ) : (
            <ul className="td-list">
              {ts.dueToday.items.map((t) => (
                <li key={t.taskId} className="td-row">
                  <button className={`tk-check ${t.completed ? "on" : ""}`} aria-pressed={t.completed} aria-label={`${t.title}: ${t.completed ? "выполнена" : "не выполнена"}`} onClick={() => toggleTask(t.taskId, !t.completed)}>{t.completed ? "✓" : ""}</button>
                  <span className={t.completed ? "td-done-text" : ""}>{t.title}</span>
                  <span className="tk-chip" style={{ borderColor: PRIORITY_COLOR[t.priority], color: PRIORITY_COLOR[t.priority] }}>{t.priority}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="app-card">
          <div className="td-card-head">
            <h2>⚠ Просрочено / важно</h2>
            {ts && ts.overdue.total > 0 && <a className="app-link" href="/app/tasks?filter=overdue">Показать все →</a>}
          </div>
          {!ts ? <p className="app-muted td-empty">🔒 Задачи недоступны</p> : ts.focus.length === 0 ? <p className="app-muted td-empty">Просроченного и срочного нет</p> : (
            <ul className="td-list">
              {ts.focus.map((t) => (
                <li key={t.taskId} className="td-row">
                  <span className="td-grow">
                    <span>{t.title}</span>
                    <small className="app-muted">{t.displayStatus === "Просрочено" ? `Просрочено${t.dueDate ? ` · ${t.dueDate}` : ""}` : `до ${t.dueDate}`}</small>
                  </span>
                  <span className="tk-chip" style={{ borderColor: PRIORITY_COLOR[t.priority], color: PRIORITY_COLOR[t.priority] }}>{t.priority}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="app-card">
          <h2>Активность</h2>
          <div className="td-bar"><div className="td-bar-label">Сегодня <b>{sum.progress}%</b></div><div className="td-track"><div className="td-fill" style={{ width: `${sum.progress}%` }} /></div></div>
          {hs && <div className="td-bar"><div className="td-bar-label">Привычки {hs.progress}%</div><div className="td-track"><div className="td-fill" style={{ width: `${hs.progress}%` }} /></div></div>}
          {ts && <div className="td-bar"><div className="td-bar-label">Задачи {pct(ts.dueToday.completed, ts.dueToday.total)}%</div><div className="td-track"><div className="td-fill" style={{ width: `${pct(ts.dueToday.completed, ts.dueToday.total)}%` }} /></div></div>}
        </section>
      </div>

      {adding === "habit" && <HabitForm habit={null} busy={busy} onCancel={() => setAdding(null)} onSave={saveHabit} />}
      {adding === "task" && <TaskForm task={null} busy={busy} defaultDue={info.iso} onCancel={() => setAdding(null)} onSave={saveTask} />}
    </>
  );
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

function Locked({ title, text }: { title: string; text: string }) {
  return (
    <div className="td-locked">
      <div>🔒</div>
      <b>{title}</b>
      <p className="app-muted">{text}</p>
      <a className="btn" href="/app">Подробнее</a>
    </div>
  );
}
