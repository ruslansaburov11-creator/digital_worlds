import { useFreshness } from "../useFreshness";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import { loadHabits, loadLogsBetween, setDone, HabitsError } from "../../lib/habitsApi";
import { addTask, loadTasks, ModuleError, setTaskDueDate, setTaskStatus, type TaskInput } from "../../lib/tasksApi";
import { todayKey, type Task } from "../../lib/taskStats";
import { buildCumulative, buildDaily, buildSummary, computeWeekDays, habitsForWeek, tasksForWeek, weekLabel, type WeekDay } from "../../lib/weekStats";
import type { TodayTask } from "../../lib/todayStats";
import { useAccess } from "../access";
import { ChartCanvas } from "../Chart";
import { ModulePage } from "../ModulePage";
import { useNav } from "../router";
import { useOpenLocked } from "../Shell";
import { chartNeutrals, type Theme } from "../theme";
import { Modal, Skeleton, useToast } from "../ui";
import { TaskModal } from "./TasksPage";

// WEEK: the original Habit Flow week screen — header with week navigation, 4 KPI cards, seven day cards, habits of the week,
// load and progress charts, focus list and summary.

interface HabitRow { habit_id: string; emoji: string; name: string; active: boolean }
const PRIORITY_CHIP: Record<string, string> = { "Критический": "tk-chip-priority-critical", "Высокий": "tk-chip-priority-high", "Средний": "tk-chip-priority-medium", "Низкий": "tk-chip-priority-low", "Очень низкий": "tk-chip-priority-verylow", "Без приоритета": "tk-chip-priority-none" };

export function WeekPage() {
  return <ModulePage id="WEEK">{() => <WeekView />}</ModulePage>;
}

function WeekView() {
  const toast = useToast();
  const { go } = useNav();
  const { has } = useAccess();
  const openLocked = useOpenLocked();
  const canHabits = has?.HABITS === true;
  const canTasks = has?.TASKS === true;
  const [now] = useState(() => new Date());
  const [offset, setOffset] = useState(0);
  const [habits, setHabits] = useState<HabitRow[]>([]);
  const [done, setDoneMapState] = useState<Record<string, Set<string>>>({});
  const [tasks, setTasksState] = useState<Task[]>([]);
  const doneRef = useRef(done);    // freshest state, readable synchronously: two clicks within one render must not overwrite each other
  const tasksRef = useRef(tasks);
  const setDoneMap = (m: Record<string, Set<string>>) => { doneRef.current = m; setDoneMapState(m); };
  const setTasks = (t: Task[]) => { tasksRef.current = t; setTasksState(t); };
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState<Record<string, true>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});
  const [adding, setAdding] = useState<string | null>(null);      // ISO date a new task is being added for
  const [dayOpen, setDayOpen] = useState<string | null>(null);
  const [menu, setMenu] = useState<{ task: TodayTask; top: number; left: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const todayIso = todayKey(now);
  const days = useMemo(() => computeWeekDays(offset, now), [offset, now]);

  const fail = useCallback((e: unknown) => {
    if ((e instanceof ModuleError || e instanceof HabitsError) && e.kind === "no_access") return;
    toast(e instanceof Error ? e.message : "Не получилось загрузить.", true);
  }, [toast]);

  const fresh = useFreshness();
  const load = useCallback(async (list: WeekDay[]) => {
    const isFresh = fresh.begin();
    try {
      const [h, l, t] = await Promise.all([
        canHabits ? loadHabits() : Promise.resolve([] as HabitRow[]),
        canHabits ? loadLogsBetween(list[0].iso, list[6].iso) : Promise.resolve({} as Record<string, Set<string>>),
        canTasks ? loadTasks() : Promise.resolve([] as Task[]),
      ]);
      if (!isFresh()) return;
      setHabits(h.filter((x) => x.active)); setDoneMap(l); setTasks(t);
    } catch (e) { fail(e); } finally { setLoaded(true); }
  }, [fail, canHabits, canTasks, fresh]);
  useEffect(() => { void load(days); }, [load, days]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const t = setTimeout(() => document.addEventListener("click", close), 0);
    return () => { clearTimeout(t); document.removeEventListener("click", close); };
  }, [menu]);

  const hw = useMemo(() => (canHabits ? habitsForWeek(habits, done, days) : null), [canHabits, habits, done, days]);
  const tw = useMemo(() => (canTasks ? tasksForWeek(tasks, days, todayIso) : null), [canTasks, tasks, days, todayIso]);
  const daily = useMemo(() => buildDaily(days, hw, tw), [days, hw, tw]);
  const cumulative = useMemo(() => buildCumulative(daily), [daily]);
  const sum = useMemo(() => buildSummary(hw, tw, daily), [hw, tw, daily]);

  const mark = (key: string, on: boolean) => (on ? setPending((p) => ({ ...p, [key]: true })) : setPending((p) => { const { [key]: _d, ...r } = p; void _d; return r; }));

  async function toggleHabit(id: string, date: string) {
    fresh.edit();
    if (date > todayIso) return;                       // the database refuses future days
    const key = `${id}|${date}`;
    const set = new Set(doneRef.current[id] ?? []);
    const nextDone = !set.has(date);
    if (nextDone) set.add(date); else set.delete(date);
    setDoneMap({ ...doneRef.current, [id]: set });
    mark(key, true); setFailed((f) => { const { [key]: _d, ...r } = f; void _d; return r; });
    try { await setDone(id, date, nextDone); } catch (e) {
      const back = new Set(doneRef.current[id] ?? []);
      if (nextDone) back.delete(date); else back.add(date);
      setDoneMap({ ...doneRef.current, [id]: back });
      setFailed((f) => ({ ...f, [key]: true }));
      fail(e);
    } finally { mark(key, false); }
  }
  async function toggleTask(taskId: string, completed: boolean) {
    fresh.edit();
    const before = tasksRef.current.find((t) => t.task_id === taskId);
    setTasks(tasksRef.current.map((t) => t.task_id !== taskId ? t : completed ? { ...t, status: "Завершено", completed: true } : { ...t, status: "Не начато", completed: false }));
    mark(taskId, true); setFailed((f) => { const { [taskId]: _d, ...r } = f; void _d; return r; });
    try { await setTaskStatus(taskId, completed ? "Завершено" : "Не начато"); void load(days); } catch (e) {
      if (before) setTasks(tasksRef.current.map((t) => (t.task_id === taskId ? before : t)));
      setFailed((f) => ({ ...f, [taskId]: true }));
      fail(e);
    } finally { mark(taskId, false); }
  }
  async function moveTask(taskId: string, date: string) {
    try { await setTaskDueDate(taskId, date); await load(days); toast("✓ Задача перенесена"); } catch (e) { fail(e); }
  }
  async function saveTask(input: TaskInput) {
    setBusy(true);
    try { await addTask(input, tasks.reduce((m, t) => Math.max(m, t.sort_order), 0) + 1); await load(days); setAdding(null); toast("Сохранено"); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  if (!loaded) return <Skeleton />;

  const labels = days.map((d) => d.label);
  const busiest = sum.busiestDay ? days.find((d) => d.iso === sum.busiestDay)?.label ?? sum.busiestDay : "—";
  const isCurrent = offset === 0;

  const dayTaskRow = (t: TodayTask) => (
    <div key={t.taskId} className={`wk-day-task${t.completed ? " wk-day-task-done" : ""}${pending[t.taskId] ? " wk-day-task-pending" : ""}${failed[t.taskId] ? " wk-day-task-failed" : ""}`}>
      <button className={`tk-check${t.completed ? " tk-checked" : ""}`} type="button" aria-label={t.title} aria-pressed={t.completed} onClick={(e) => { e.stopPropagation(); void toggleTask(t.taskId, !t.completed); }}>{t.completed ? "✓" : ""}</button>
      <div className="wk-day-task-title">{t.title}</div>
      <button className="wk-day-task-move" type="button" title="Перенести" aria-label="Перенести задачу" onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ task: t, top: r.bottom + 4, left: Math.max(8, r.right - 160) }); }}>⋯</button>
    </div>
  );

  return (
    <div className="dashboard-content">
      <section className="panel wk-header-panel">
        <div>
          <div className="wk-title">НЕДЕЛЯ</div>
          <div className="wk-week-label">{weekLabel(days)}</div>
        </div>
        <div className="wk-nav-controls">
          <button className="period-btn" type="button" aria-label="Предыдущая неделя" onClick={() => setOffset(offset - 1)}>‹</button>
          <button className={`wk-today-btn${isCurrent ? " wk-nav-current" : ""}`} type="button" onClick={() => setOffset(0)}>Сегодня</button>
          <button className="period-btn" type="button" aria-label="Следующая неделя" onClick={() => setOffset(offset + 1)}>›</button>
        </div>
      </section>

      <section className="wk-kpi-row">
        <div className="wk-kpi-card wk-kpi-blue"><div className="wk-kpi-label">ЗАДАЧИ</div><div className="wk-kpi-value">{tw ? tw.total : "—"}</div></div>
        <div className="wk-kpi-card wk-kpi-mint"><div className="wk-kpi-label">ВЫПОЛНЕНО</div><div className="wk-kpi-value">{tw ? tw.completed : "—"}</div></div>
        <div className="wk-kpi-card wk-kpi-pink"><div className="wk-kpi-label">ПРИВЫЧКИ</div><div className="wk-kpi-value">{hw ? `${hw.completed} / ${hw.total}` : "—"}</div></div>
        <div className="wk-kpi-card wk-kpi-violet"><div className="wk-kpi-label">ПРОГРЕСС</div><div className="wk-kpi-value">{sum.overallProgress}%</div></div>
      </section>

      <section className="panel wk-plan-panel">
        <div className="panel-title">НЕДЕЛЬНЫЙ ПЛАН</div>
        <div className="wk-day-grid">
          {days.map((d, i) => {
            const isToday = d.iso === todayIso, isPast = d.iso < todayIso;
            const dayTasks = tw?.byDay[d.iso] ?? [];
            const shown = dayTasks.slice(0, 3);
            const dayHabits = hw ? hw.items.filter((h) => h.perDay.some((p) => p.date === d.iso)).length : 0;
            return (
              <div key={d.iso} className={`wk-day-card${isToday ? " wk-day-today" : ""}${isPast && !isToday ? " wk-day-past" : ""}`}>
                <div className="wk-day-head" onClick={() => (isToday ? go("/today") : setDayOpen(d.iso))}>
                  <div className="wk-day-dow">{d.label}</div>
                  <div className="wk-day-num">{d.iso.slice(8, 10)}.{d.iso.slice(5, 7)}</div>
                </div>
                <div className="wk-day-counts">{tw ? `${dayTasks.length} задач` : ""}{tw && hw ? " · " : ""}{hw ? `${dayHabits} привычек` : ""}</div>
                <div className="wk-day-progress-track"><div className="wk-day-progress-fill" style={{ width: `${daily[i]?.progress ?? 0}%` }} /></div>
                {tw && (
                  <>
                    <div className="wk-day-task-list">
                      {shown.map(dayTaskRow)}
                      {dayTasks.length > shown.length && <div className="wk-day-more">+{dayTasks.length - shown.length} ещё</div>}
                    </div>
                    {(!isPast || isToday) && <button className="wk-day-add-btn" type="button" onClick={() => setAdding(d.iso)}>+ Добавить</button>}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="panel wk-habits-panel">
        <div className="panel-title">ПРИВЫЧКИ НЕДЕЛИ</div>
        {!hw ? (
          <div className="wk-locked">
            <div className="wk-locked-icon">🔒</div>
            <div className="wk-locked-text">Откройте Habit Tracker, чтобы видеть и отмечать привычки этой недели.</div>
            <button className="btn-secondary" type="button" onClick={() => openLocked("HABITS")}>Подробнее</button>
          </div>
        ) : hw.items.length === 0 ? (
          <div className="empty-state"><div>Привычки пока не добавлены</div></div>
        ) : (
          <div className="wk-habits-table">
            <div className="wk-habit-row wk-habit-header">
              <div className="wk-habit-name" />
              {days.map((d) => <div key={d.iso} className={`wk-habit-day-label${d.iso === todayIso ? " wk-habit-day-today" : ""}`}>{d.label}</div>)}
            </div>
            {hw.items.map((h) => (
              <div className="wk-habit-row" key={h.id}>
                <div className="wk-habit-name">{h.emoji} {h.name}</div>
                {h.perDay.map((p) => {
                  const key = `${h.id}|${p.date}`;
                  return <button key={p.date} type="button" className={`tk-check wk-habit-cell${p.completed ? " tk-checked" : ""}${pending[key] ? " wk-day-task-pending" : ""}${failed[key] ? " wk-day-task-failed" : ""}`} aria-pressed={p.completed} aria-label={`${h.name}, ${p.date}`} style={p.date > todayIso ? { opacity: 0.4, cursor: "default" } : undefined} onClick={() => void toggleHabit(h.id, p.date)}>{p.completed ? "✓" : ""}</button>;
                })}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="wk-charts-row">
        <div className="panel wk-chart-panel">
          <div className="panel-title">НАГРУЗКА ПО ДНЯМ</div>
          <div className="wk-chart-wrap"><ChartCanvas build={(t) => loadConfig(labels, daily.map((d) => d.habitsTotal), daily.map((d) => d.tasksTotal), t)} /></div>
        </div>
        <div className="panel wk-chart-panel">
          <div className="panel-title">ПРОГРЕСС НЕДЕЛИ</div>
          <div className="wk-chart-wrap"><ChartCanvas build={(t) => progressConfig(labels, cumulative, t)} /></div>
        </div>
      </section>

      <section className="panel wk-focus-panel">
        <div className="wk-focus-header">
          <div className="panel-title">ФОКУС НЕДЕЛИ</div>
          <div className={`wk-overdue-count${tw && tw.overdue.length > 0 ? " wk-overdue-warn" : ""}`}>{tw ? (tw.overdue.length > 0 ? `⚠ ${tw.overdue.length} просрочено` : "✓ Просроченных задач нет") : ""}</div>
        </div>
        {!tw ? <div className="empty-state"><div>🔒 Задачи недоступны</div></div> : tw.focus.length === 0 ? (
          <div className="empty-state"><div>На этой неделе всё под контролем</div></div>
        ) : (
          <div className="wk-focus-list">
            {tw.focus.map((t) => (
              <div key={t.taskId} className="wk-focus-row" onClick={() => go("/tasks")}>
                <div className="wk-focus-text">
                  <div className="wk-focus-title">{t.title}</div>
                  <div className="wk-focus-meta">{t.displayStatus === "Просрочено" ? "Просрочено · " : ""}{t.dueDate || "—"}</div>
                </div>
                <span className={`tk-chip ${PRIORITY_CHIP[t.priority] ?? "tk-chip-priority-none"}`}><span className="tk-chip-dot" />{t.priority}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="panel wk-summary-panel">
        <div className="wk-summary-row">
          <div className="wk-summary-item"><div className="wk-summary-label">Выполнено задач</div><div className="wk-summary-value">{sum.tasksCompleted} / {sum.tasksTotal}</div></div>
          <div className="wk-summary-item"><div className="wk-summary-label">Выполнено привычек</div><div className="wk-summary-value">{sum.habitsCompleted} / {sum.habitsTotal}</div></div>
          <div className="wk-summary-item"><div className="wk-summary-label">Средний прогресс</div><div className="wk-summary-value">{sum.overallProgress}%</div></div>
          <div className="wk-summary-item"><div className="wk-summary-label">Самый загруженный день</div><div className="wk-summary-value">{busiest}</div></div>
        </div>
        <div className="wk-summary-actions">
          <button className="btn-secondary" type="button" onClick={() => go("/tasks")}>Все задачи →</button>
          <button className="btn-secondary" type="button" onClick={() => go("/habits")}>Привычки →</button>
        </div>
      </section>

      {menu && (
        <div className="row-context-menu" style={{ top: menu.top, left: menu.left }} onClick={(e) => e.stopPropagation()}>
          {days.map((d) => (
            <button key={d.iso} type="button" disabled={d.iso === menu.task.dueDate || d.iso < todayIso} title={d.iso < todayIso ? "Нельзя перенести в прошлое" : undefined} onClick={() => { const id = menu.task.taskId; setMenu(null); void moveTask(id, d.iso); }}>
              {d.label} {d.iso.slice(8, 10)}{d.iso === menu.task.dueDate ? " (сейчас)" : ""}
            </button>
          ))}
        </div>
      )}

      {dayOpen && (() => {
        const d = days.find((x) => x.iso === dayOpen);
        if (!d) return null;
        const dTasks = tw?.byDay[d.iso] ?? [];
        return (
          <Modal wide title={`${d.label}, ${d.iso}`} onClose={() => setDayOpen(null)}
            actions={<>{tw && d.iso >= todayIso && <button className="btn-secondary" type="button" onClick={() => { setDayOpen(null); setAdding(d.iso); }}>+ Добавить задачу</button>}<button className="btn-primary" type="button" onClick={() => setDayOpen(null)}>Закрыть</button></>}>
            <div className="modal-field">
              <label>Задачи</label>
              <div className="wk-list">{!tw ? "🔒 Задачи недоступны" : dTasks.length === 0 ? "Задач нет" : dTasks.map(dayTaskRow)}</div>
            </div>
            <div className="modal-field">
              <label>Привычки</label>
              <div className="wk-list">
                {!hw ? "🔒 Привычки недоступны" : hw.items.map((h) => {
                  const p = h.perDay.find((x) => x.date === d.iso);
                  if (!p) return null;
                  return (
                    <div className="wk-day-task" key={h.id}>
                      <button className={`tk-check${p.completed ? " tk-checked" : ""}`} type="button" aria-pressed={p.completed} aria-label={h.name} onClick={() => void toggleHabit(h.id, d.iso)}>{p.completed ? "✓" : ""}</button>
                      <div className="wk-day-task-title">{h.emoji} {h.name}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </Modal>
        );
      })()}

      {adding && <TaskModal task={null} busy={busy} defaultDue={adding} title="Новая задача" onClose={() => setAdding(null)} onSave={saveTask} />}
    </div>
  );
}

// ---- original Chart.js configurations (WeekScripts.html: WK_initCharts) ----

function loadConfig(labels: string[], habits: number[], tasks: number[], theme: Theme): ChartConfiguration {
  const n = chartNeutrals(theme);
  return {
    type: "bar",
    data: { labels, datasets: [
      { label: "Привычки", data: habits, backgroundColor: "#8D6AE6", borderRadius: 4, stack: "load" },
      { label: "Задачи", data: tasks, backgroundColor: "#63B3DA", borderRadius: 4, stack: "load" },
    ] },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { x: { stacked: true, grid: { display: false }, ticks: { color: n.tick } }, y: { stacked: true, beginAtZero: true, ticks: { color: n.tick, precision: 0 }, grid: { color: n.grid } } },
      plugins: { legend: { display: true, position: "bottom", labels: { color: n.tick, boxWidth: 10, font: { size: 11 } } } },
      animation: { duration: 250 },
    },
  };
}

function progressConfig(labels: string[], data: Array<number | null>, theme: Theme): ChartConfiguration {
  const n = chartNeutrals(theme);
  return {
    type: "line",
    data: { labels, datasets: [{ data, borderColor: "#59C7A6", backgroundColor: "rgba(89,199,166,.18)", fill: true, tension: 0.35, pointRadius: 3, borderWidth: 2, spanGaps: false }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { x: { grid: { color: n.grid }, ticks: { color: n.tick } }, y: { min: 0, max: 100, grid: { color: n.grid }, ticks: { color: n.tick, stepSize: 25 } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.parsed.y}%` } } },
      animation: { duration: 250 },
    },
  };
}
