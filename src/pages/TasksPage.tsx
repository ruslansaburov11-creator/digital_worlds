import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ModuleGate } from "../components/ModuleGate";
import { Donut, HBars } from "../components/charts";
import {
  addTask, deleteTask, loadTasks, ModuleError, setTaskStatus, updateTask, type TaskInput,
} from "../lib/tasksApi";
import {
  applyFilters, computeStats, daysLeft, displayStatus, DISPLAY_STATUSES, FILTERS, IMPORTANCE_VALUES, KANBAN_COLUMNS, matchesPreset,
  PRIORITIES, PRIORITY_COLOR, STATUS_COLOR, STATUSES, todayKey, type Preset, type SortKey, type Task,
} from "../lib/taskStats";

export function TasksPage() {
  return (
    <ModuleGate moduleId="TASKS" route="/app/tasks" productSlug="task-tracker" title="Задачи" wide>
      {({ denied }) => <TasksView denied={denied} />}
    </ModuleGate>
  );
}

function TasksView({ denied }: { denied: () => void }) {
  const [tasks, setTasksState] = useState<Task[]>([]);
  const tasksRef = useRef<Task[]>([]);   // the freshest list, readable synchronously (quick consecutive clicks)
  const setTasks = useCallback((t: Task[]) => { tasksRef.current = t; setTasksState(t); }, []);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<Preset>(() => {
    const f = new URLSearchParams(window.location.search).get("filter");
    return FILTERS.some((x) => x.key === f) ? (f as Preset) : "all";
  });
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("dueDate");
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [removing, setRemoving] = useState<Task | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const before = useRef<Record<string, string>>({});   // task id -> status right before it was last checked (to restore on uncheck)
  const today = todayKey();

  const fail = useCallback((e: unknown) => {
    if (e instanceof ModuleError && e.kind === "no_access") { denied(); return; }
    setError(e instanceof Error ? e.message : "Не получилось сохранить.");
  }, [denied]);

  const refresh = useCallback(async () => {
    try { setTasks(await loadTasks()); setError(null); } catch (e) { fail(e); } finally { setLoaded(true); }
  }, [fail, setTasks]);
  useEffect(() => { void refresh(); }, [refresh]);

  const stats = useMemo(() => computeStats(tasks, today), [tasks, today]);
  const visible = useMemo(() => applyFilters(tasks, { preset, search, sort }, today), [tasks, preset, search, sort, today]);

  async function toggle(t: Task) {
    const next = t.completed ? (before.current[t.task_id] && before.current[t.task_id] !== "Завершено" ? before.current[t.task_id] : "Не начато") : "Завершено";
    if (!t.completed) before.current[t.task_id] = t.status;
    const snapshot = tasksRef.current.find((x) => x.task_id === t.task_id);
    // optimistic, mirroring what the database trigger does (completed <=> status, kanban Готово)
    setTasks(tasksRef.current.map((x) => x.task_id !== t.task_id ? x : next === "Завершено"
      ? { ...x, status: "Завершено", completed: true, kanban: "Готово" }
      : { ...x, status: next as Task["status"], completed: false, kanban: x.kanban === "Готово" ? "Бэклог" : x.kanban }));
    try { await setTaskStatus(t.task_id, next); void refresh(); } catch (e) {
      if (snapshot) setTasks(tasksRef.current.map((x) => (x.task_id === t.task_id ? snapshot : x)));
      fail(e);
    }
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try { await action(); await refresh(); setEditing(null); setRemoving(null); } catch (e) { fail(e); } finally { setBusy(false); }
  }
  const nextSort = () => tasks.reduce((m, t) => Math.max(m, t.sort_order), 0) + 1;

  return (
    <>
      <section className="app-card tk-head">
        <div>
          <h1>Задачи</h1>
          <p className="app-muted">Планируйте, расставляйте приоритеты и контролируйте дедлайны.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing("new")}>+ Новая задача</button>
      </section>

      {error && <p className="app-error" role="alert" onClick={() => setError(null)}>{error}</p>}

      <div className="kpi-row tk-kpis">
        <div className="app-card kpi"><span>Всего задач</span><b>{stats.kpi.total}</b></div>
        <div className="app-card kpi"><span>Активные</span><b>{stats.kpi.active}</b></div>
        <div className="app-card kpi"><span>На сегодня</span><b>{stats.kpi.today}</b></div>
        <div className="app-card kpi"><span>Просрочено</span><b className={stats.kpi.overdue ? "tk-bad" : ""}>{stats.kpi.overdue}</b></div>
        <div className="app-card kpi kpi-main"><span>Выполнено</span><b>{stats.kpi.completed}</b></div>
      </div>

      <div className="tk-row">
        <section className="app-card">
          <h2>Фильтры</h2>
          <div className="tk-filters">
            {FILTERS.map((f) => (
              <button key={f.key} className={`tk-filter ${preset === f.key ? "on" : ""}`} onClick={() => setPreset(f.key)}>
                <span>{f.label}</span><b>{tasks.filter((t) => matchesPreset(t, f.key, today)).length}</b>
              </button>
            ))}
          </div>
        </section>
        <section className="app-card">
          <h2>Статус задач</h2>
          <div className="tk-donut">
            <Donut center={stats.kpi.active} slices={DISPLAY_STATUSES.map((s) => ({ label: s, value: stats.statusCounts[s] || 0, color: STATUS_COLOR[s] }))} />
            <ul className="tk-legend">
              {DISPLAY_STATUSES.map((s) => <li key={s}><i style={{ background: STATUS_COLOR[s] }} />{s}<b>{stats.statusCounts[s] || 0}</b></li>)}
            </ul>
          </div>
        </section>
        <section className="app-card">
          <h2>Приоритеты</h2>
          <HBars items={PRIORITIES.map((p) => ({ label: p, value: stats.priorityCounts[p] || 0, color: PRIORITY_COLOR[p] }))} />
        </section>
      </div>

      <section className="app-card tk-toolbar">
        <input className="tk-search" type="search" placeholder="Поиск по названию и описанию…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Поиск" />
        <select className="tk-select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Сортировка">
          <option value="dueDate">По дедлайну</option>
          <option value="priority">По приоритету</option>
          <option value="newest">Сначала новые</option>
          <option value="oldest">Сначала старые</option>
        </select>
      </section>

      <section className="app-card tk-list-card">
        <h2>Список задач</h2>
        {!loaded ? <p className="app-muted">Загружаем…</p> : tasks.length === 0 ? (
          <div className="tk-empty">
            <div className="tk-empty-emoji">✅</div>
            <b>Всё чисто</b>
            <p className="app-muted">Создайте первую задачу, чтобы начать планирование.</p>
            <button className="btn btn-primary" onClick={() => setEditing("new")}>+ Новая задача</button>
          </div>
        ) : visible.length === 0 ? <p className="app-muted tk-none">Ничего не найдено</p> : (
          <ul className="tk-list">
            {visible.map((t) => {
              const ds = displayStatus(t, today);
              const left = daysLeft(t, today);
              return (
                <li key={t.task_id} className={`tk-task ${t.completed ? "done" : ""}`}>
                  <button className={`tk-check ${t.completed ? "on" : ""}`} onClick={() => toggle(t)} aria-pressed={t.completed} aria-label={`${t.title}: ${t.completed ? "выполнена" : "не выполнена"}`}>{t.completed ? "✓" : ""}</button>
                  <button className="tk-title" onClick={() => setEditing(t)} title="Изменить">
                    <span>{t.title}</span>
                    {t.description && <small>{t.description}</small>}
                  </button>
                  <div className="tk-meta">
                    <span className="tk-chip" style={{ borderColor: STATUS_COLOR[ds], color: STATUS_COLOR[ds] }}>{ds}</span>
                    <span className="tk-chip" style={{ borderColor: PRIORITY_COLOR[t.priority], color: PRIORITY_COLOR[t.priority] }}>{t.priority}</span>
                    {t.owner && <span className="tk-small" title="Исполнитель">👤 {t.owner}</span>}
                    {(t.start_date || t.due_date) && <span className="tk-small">{fmt(t.start_date)} → {fmt(t.due_date)}</span>}
                    {t.completed ? <span className="tk-days ok">✓</span> : left !== null && <span className={`tk-days ${left < 0 ? "late" : left === 0 ? "now" : ""}`} title="Дней до срока">{left}</span>}
                    <span className="tk-small">{t.kanban}</span>
                    <span className="tk-small">{t.importance}</span>
                  </div>
                  <div className="tk-menu-wrap">
                    <button className="app-icon-btn" onClick={() => setMenuFor(menuFor === t.task_id ? null : t.task_id)} aria-label="Действия">⋯</button>
                    {menuFor === t.task_id && (
                      <div className="tk-menu">
                        <button onClick={() => { setMenuFor(null); setEditing(t); }}>Редактировать</button>
                        <button className="danger" onClick={() => { setMenuFor(null); setRemoving(t); }}>Удалить</button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {editing && (
        <TaskForm
          task={editing === "new" ? null : editing}
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={(input) => run(() => (editing === "new" ? addTask(input, nextSort()) : updateTask(editing.task_id, input)))}
        />
      )}
      {removing && (
        <div className="modal-back" onClick={() => setRemoving(null)}>
          <div className="app-card modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>Удалить задачу?</h2>
            <p className="app-muted">«{removing.title}» будет удалена. Это действие нельзя отменить.</p>
            <div className="habits-actions">
              <button className="btn btn-primary" disabled={busy} onClick={() => run(() => deleteTask(removing.task_id))}>Удалить</button>
              <button className="btn" onClick={() => setRemoving(null)}>Отмена</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

const fmt = (d: string | null) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}` : "—");

export function TaskForm({ task, busy, onSave, onCancel, defaultDue = "" }: { task: Task | null; busy: boolean; onSave(i: TaskInput): void; onCancel(): void; defaultDue?: string }) {
  const [f, setF] = useState<TaskInput>({
    title: task?.title ?? "", description: task?.description ?? "", status: task?.status ?? "Не начато", priority: task?.priority ?? "Средний",
    owner: task?.owner ?? "", start_date: task?.start_date ?? "", due_date: task ? (task.due_date ?? "") : defaultDue, kanban: task?.kanban ?? "Бэклог", importance: task?.importance ?? "Важно",
  });
  const set = (k: keyof TaskInput) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  function submit(e: FormEvent) { e.preventDefault(); onSave(f); }
  return (
    <div className="modal-back" onClick={onCancel}>
      <form className="app-card modal tk-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{task ? "Редактировать задачу" : "Новая задача"}</h2>
        <label>Название<input value={f.title} onChange={set("title")} maxLength={200} required autoFocus /></label>
        <label>Описание<textarea value={f.description} onChange={set("description")} maxLength={2000} rows={3} /></label>
        <div className="tk-grid2">
          <label>Статус<select value={f.status} onChange={set("status")}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Приоритет<select value={f.priority} onChange={set("priority")}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Исполнитель<input value={f.owner} onChange={set("owner")} maxLength={80} /></label>
          <label>Колонка<select value={f.kanban} onChange={set("kanban")}>{KANBAN_COLUMNS.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label>Начало<input type="date" value={f.start_date} onChange={set("start_date")} /></label>
          <label>Срок<input type="date" value={f.due_date} onChange={set("due_date")} /></label>
        </div>
        <div className="tk-importance" role="group" aria-label="Важность">
          {IMPORTANCE_VALUES.map((v) => <button type="button" key={v} className={`tk-filter ${f.importance === v ? "on" : ""}`} onClick={() => setF({ ...f, importance: v })}>{v}</button>)}
        </div>
        <div className="habits-actions">
          <button className="btn btn-primary" disabled={busy || !f.title.trim()}>Сохранить</button>
          <button type="button" className="btn" onClick={onCancel}>Отмена</button>
        </div>
      </form>
    </div>
  );
}
