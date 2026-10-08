import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ModuleGate } from "../components/ModuleGate";
import { LineChart, StackedBars } from "../components/charts";
import { callApi } from "../lib/api";
import { loadHabits, loadLogsBetween, setDone, HabitsError } from "../lib/habitsApi";
import { addTask, loadTasks, ModuleError, setTaskDueDate, setTaskStatus, type TaskInput } from "../lib/tasksApi";
import { PRIORITY_COLOR, todayKey, type Task } from "../lib/taskStats";
import { buildCumulative, buildDaily, buildSummary, computeWeekDays, habitsForWeek, tasksForWeek, weekLabel } from "../lib/weekStats";
import type { TodayTask } from "../lib/todayStats";
import { TaskForm } from "./TasksPage";

interface ModuleRow { module_id: string; has_access: boolean }
interface HabitRow { habit_id: string; emoji: string; name: string; active: boolean }

export function WeekPage() {
  return (
    <ModuleGate moduleId="WEEK" route="/app/week" productSlug="weekly-planner" title="Неделя" wide>
      {() => <WeekView />}
    </ModuleGate>
  );
}

function WeekView() {
  const [now] = useState(() => new Date());
  const [offset, setOffset] = useState(0);
  const [canHabits, setCanHabits] = useState(false);
  const [canTasks, setCanTasks] = useState(false);
  const [habits, setHabits] = useState<HabitRow[]>([]);
  const [done, setDoneMapState] = useState<Record<string, Set<string>>>({});
  const [tasks, setTasksState] = useState<Task[]>([]);
  // the freshest state, readable synchronously: two clicks within one render must not overwrite each other
  const doneRef = useRef(done);
  const tasksRef = useRef(tasks);
  const setDoneMap = (m: Record<string, Set<string>>) => { doneRef.current = m; setDoneMapState(m); };
  const setTasks = (t: Task[]) => { tasksRef.current = t; setTasksState(t); };
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);   // ISO date a new task is being added for
  const [dayOpen, setDayOpen] = useState<string | null>(null);
  const [moving, setMoving] = useState<string | null>(null);   // task id whose "move to" menu is open
  const [busy, setBusy] = useState(false);

  const todayIso = todayKey(now);
  const days = useMemo(() => computeWeekDays(offset, now), [offset, now]);

  const fail = useCallback((e: unknown) => {
    if ((e instanceof ModuleError || e instanceof HabitsError) && e.kind === "no_access") return;
    setError(e instanceof Error ? e.message : "Не получилось загрузить.");
  }, []);

  const load = useCallback(async (list: ReturnType<typeof computeWeekDays>) => {
    try {
      const r = await callApi<{ modules: ModuleRow[] }>("user-api", "GET", "/modules");
      const ch = !!r.modules.find((m) => m.module_id === "HABITS")?.has_access;
      const ct = !!r.modules.find((m) => m.module_id === "TASKS")?.has_access;
      setCanHabits(ch); setCanTasks(ct);
      const [h, l, t] = await Promise.all([
        ch ? loadHabits() : Promise.resolve([] as HabitRow[]),
        ch ? loadLogsBetween(list[0].iso, list[6].iso) : Promise.resolve({} as Record<string, Set<string>>),
        ct ? loadTasks() : Promise.resolve([] as Task[]),
      ]);
      setHabits(h.filter((x) => x.active)); setDoneMap(l); setTasks(t); setError(null);
    } catch (e) { fail(e); } finally { setLoaded(true); }
  }, [fail]);
  useEffect(() => { void load(days); }, [load, days]);

  const hw = useMemo(() => (canHabits ? habitsForWeek(habits, done, days) : null), [canHabits, habits, done, days]);
  const tw = useMemo(() => (canTasks ? tasksForWeek(tasks, days, todayIso) : null), [canTasks, tasks, days, todayIso]);
  const daily = useMemo(() => buildDaily(days, hw, tw), [days, hw, tw]);
  const cumulative = useMemo(() => buildCumulative(daily), [daily]);
  const sum = useMemo(() => buildSummary(hw, tw, daily), [hw, tw, daily]);

  async function toggleHabit(id: string, date: string) {
    const set = new Set(doneRef.current[id] ?? []);
    const nextDone = !set.has(date);
    if (nextDone) set.add(date); else set.delete(date);
    setDoneMap({ ...doneRef.current, [id]: set });
    try { await setDone(id, date, nextDone); } catch (e) {
      const back = new Set(doneRef.current[id] ?? []);
      if (nextDone) back.delete(date); else back.add(date);
      setDoneMap({ ...doneRef.current, [id]: back });
      fail(e);
    }
  }
  async function toggleTask(taskId: string, completed: boolean) {
    const before = tasksRef.current.find((t) => t.task_id === taskId);
    setTasks(tasksRef.current.map((t) => t.task_id !== taskId ? t : completed ? { ...t, status: "Завершено", completed: true } : { ...t, status: "Не начато", completed: false }));
    try { await setTaskStatus(taskId, completed ? "Завершено" : "Не начато"); void load(days); } catch (e) {
      if (before) setTasks(tasksRef.current.map((t) => (t.task_id === taskId ? before : t)));
      fail(e);
    }
  }
  async function moveTask(taskId: string, date: string) {
    setMoving(null);
    try { await setTaskDueDate(taskId, date); await load(days); } catch (e) { fail(e); }
  }
  async function saveTask(input: TaskInput) {
    setBusy(true);
    try { await addTask(input, tasks.reduce((m, t) => Math.max(m, t.sort_order), 0) + 1); await load(days); setAdding(null); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  if (!loaded) return <p className="app-muted">Загружаем…</p>;

  const labels = days.map((d) => d.label);
  const busiest = sum.busiestDay ? days.find((d) => d.iso === sum.busiestDay)?.label ?? sum.busiestDay : "—";
  const dayLabel = (d: { label: string; iso: string }) => `${d.label} ${d.iso.slice(8, 10)}`;

  const renderTask = (t: TodayTask) => {
    return (
      <div key={t.taskId} className={`wk-task ${t.completed ? "done" : ""}`}>
        <button className={`tk-check ${t.completed ? "on" : ""}`} aria-pressed={t.completed} aria-label={`${t.title}: ${t.completed ? "выполнена" : "не выполнена"}`} onClick={(e) => { e.stopPropagation(); void toggleTask(t.taskId, !t.completed); }}>{t.completed ? "✓" : ""}</button>
        <span className="wk-task-title">{t.title}</span>
        <div className="tk-menu-wrap">
          <button className="wk-move" title="Перенести" aria-label="Перенести задачу" onClick={(e) => { e.stopPropagation(); setMoving(moving === t.taskId ? null : t.taskId); }}>⋯</button>
          {moving === t.taskId && (
            <div className="tk-menu" role="menu">
              {days.map((d) => <button key={d.iso} disabled={d.iso === t.dueDate} onClick={() => void moveTask(t.taskId, d.iso)}>{dayLabel(d)}{d.iso === t.dueDate ? " (сейчас)" : ""}</button>)}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <section className="app-card wk-head">
        <div>
          <h1>Неделя</h1>
          <p className="app-muted wk-label">{weekLabel(days)}</p>
        </div>
        <div className="wk-nav">
          <button className="app-icon-btn" aria-label="Предыдущая неделя" onClick={() => setOffset(offset - 1)}>‹</button>
          <button className="btn" onClick={() => setOffset(0)}>Сегодня</button>
          <button className="app-icon-btn" aria-label="Следующая неделя" onClick={() => setOffset(offset + 1)}>›</button>
        </div>
      </section>

      {error && <p className="app-error" role="alert" onClick={() => setError(null)}>{error}</p>}

      <div className="kpi-row">
        <div className="app-card kpi"><span>Задачи</span><b>{tw ? tw.total : 0}</b></div>
        <div className="app-card kpi"><span>Выполнено</span><b>{tw ? tw.completed : 0}</b></div>
        <div className="app-card kpi"><span>Привычки</span><b>{hw ? `${hw.completed} / ${hw.total}` : "0 / 0"}</b></div>
        <div className="app-card kpi kpi-main"><span>Прогресс</span><b>{sum.overallProgress}%</b></div>
      </div>

      <section className="app-card wk-plan">
        <h2 className="wk-h">Недельный план</h2>
        <div className="wk-days">
          {days.map((d, i) => {
            const isToday = d.iso === todayIso, isPast = d.iso < todayIso;
            const dayTasks = tw?.byDay[d.iso] ?? [];
            const shown = dayTasks.slice(0, 3);
            return (
              <div key={d.iso} className={`wk-day ${isToday ? "today" : ""} ${isPast && !isToday ? "past" : ""}`}>
                <button className="wk-day-head" onClick={() => (isToday ? window.location.assign("/app/today") : setDayOpen(d.iso))}>
                  <b>{d.label}</b><span>{d.iso.slice(8, 10)}.{d.iso.slice(5, 7)}</span>
                </button>
                <div className="wk-counts">{tw ? `${dayTasks.length} задач` : ""}{tw && hw ? " · " : ""}{hw ? `${hw.items.length} привычек` : ""}</div>
                <div className="td-track"><div className="td-fill" style={{ width: `${daily[i].progress}%` }} /></div>
                {tw && (
                  <>
                    <div className="wk-day-tasks">
                      {shown.map(renderTask)}
                      {dayTasks.length > shown.length && <div className="wk-more">+{dayTasks.length - shown.length} ещё</div>}
                    </div>
                    <button className="wk-add" onClick={() => setAdding(d.iso)}>+ Добавить</button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="app-card">
        <h2 className="wk-h">Привычки недели</h2>
        {!hw ? (
          <div className="td-locked"><div>🔒</div><p className="app-muted">Откройте Habit Tracker, чтобы видеть и отмечать привычки этой недели.</p><a className="btn" href="/app">Подробнее</a></div>
        ) : hw.items.length === 0 ? <p className="app-muted td-empty">Привычки пока не добавлены</p> : (
          <div className="habit-grid-wrap">
            <table className="habit-grid wk-habits">
              <thead><tr><th className="habit-name-col" />{days.map((d) => <th key={d.iso} className={d.iso === todayIso ? "today" : ""}>{d.label}</th>)}</tr></thead>
              <tbody>
                {hw.items.map((h) => (
                  <tr key={h.id}>
                    <td className="habit-name-col"><span className="habit-emoji">{h.emoji}</span>{h.name}</td>
                    {h.perDay.map((p) => (
                      <td key={p.date} className={p.date === todayIso ? "today" : ""}>
                        <button className={`cell ${p.completed ? "done" : ""}`} disabled={p.date > todayIso} onClick={() => void toggleHabit(h.id, p.date)} aria-pressed={p.completed} aria-label={`${h.name}, ${p.date}: ${p.completed ? "выполнено" : "не выполнено"}`}>{p.completed ? "✓" : ""}</button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="wk-charts">
        <section className="app-card">
          <h2 className="wk-h">Нагрузка по дням</h2>
          <StackedBars labels={labels} series={[
            { name: "Привычки", color: "#8D6AE6", data: daily.map((d) => d.habitsTotal) },
            { name: "Задачи", color: "#63B3DA", data: daily.map((d) => d.tasksTotal) },
          ]} />
        </section>
        <section className="app-card">
          <h2 className="wk-h">Прогресс недели</h2>
          <LineChart labels={labels} data={cumulative} />
        </section>
      </div>

      <section className="app-card">
        <div className="td-card-head">
          <h2 className="wk-h">Фокус недели</h2>
          {tw && <span className={`wk-overdue ${tw.overdue.length ? "warn" : ""}`}>{tw.overdue.length ? `⚠ ${tw.overdue.length} просрочено` : "✓ Просроченных задач нет"}</span>}
        </div>
        {!tw ? <p className="app-muted td-empty">🔒 Задачи недоступны</p> : tw.focus.length === 0 ? <p className="app-muted td-empty">На этой неделе всё под контролем</p> : (
          <ul className="td-list">
            {tw.focus.map((t) => (
              <li key={t.taskId} className="td-row">
                <span className="td-grow"><span>{t.title}</span><small className="app-muted">{t.displayStatus === "Просрочено" ? "Просрочено · " : ""}{t.dueDate || "—"}</small></span>
                <span className="tk-chip" style={{ borderColor: PRIORITY_COLOR[t.priority], color: PRIORITY_COLOR[t.priority] }}>{t.priority}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="app-card wk-summary">
        <div><span>Выполнено задач</span><b>{sum.tasksCompleted} / {sum.tasksTotal}</b></div>
        <div><span>Выполнено привычек</span><b>{sum.habitsCompleted} / {sum.habitsTotal}</b></div>
        <div><span>Средний прогресс</span><b>{sum.overallProgress}%</b></div>
        <div><span>Самый загруженный день</span><b>{busiest}</b></div>
        <div className="wk-summary-links"><a className="btn" href="/app/tasks">Все задачи →</a><a className="btn" href="/app/habits">Привычки →</a></div>
      </section>

      {dayOpen && (() => {
        const d = days.find((x) => x.iso === dayOpen);
        if (!d) return null;
        return (
          <div className="modal-back" onClick={() => setDayOpen(null)}>
            <div className="app-card modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
              <h2>{d.label}, {d.iso}</h2>
              <h3 className="wk-sub">Задачи</h3>
              {!tw ? <p className="app-muted">🔒 Задачи недоступны</p> : (tw.byDay[d.iso] ?? []).length === 0 ? <p className="app-muted">Задач нет</p> : (tw.byDay[d.iso] ?? []).map(renderTask)}
              <h3 className="wk-sub">Привычки</h3>
              {!hw ? <p className="app-muted">🔒 Привычки недоступны</p> : hw.items.length === 0 ? <p className="app-muted">Привычек нет</p> : hw.items.map((h) => {
                const p = h.perDay.find((x) => x.date === d.iso);
                return (
                  <div key={h.id} className="wk-task">
                    <button className={`tk-check ${p?.completed ? "on" : ""}`} disabled={d.iso > todayIso} aria-pressed={!!p?.completed} onClick={() => void toggleHabit(h.id, d.iso)}>{p?.completed ? "✓" : ""}</button>
                    <span className="wk-task-title">{h.emoji} {h.name}</span>
                  </div>
                );
              })}
              <div className="habits-actions">
                {tw && <button className="btn btn-primary" onClick={() => { setDayOpen(null); setAdding(d.iso); }}>+ Добавить задачу</button>}
                <button className="btn" onClick={() => setDayOpen(null)}>Закрыть</button>
              </div>
            </div>
          </div>
        );
      })()}

      {adding && <TaskForm task={null} busy={busy} defaultDue={adding} onCancel={() => setAdding(null)} onSave={saveTask} />}
    </>
  );
}
