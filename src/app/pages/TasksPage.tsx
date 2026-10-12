import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import { addTask, deleteTask, loadTasks, ModuleError, setTaskStatus, updateTask, type TaskInput } from "../../lib/tasksApi";
import {
  applyFilters, computeStats, daysLeft, displayStatus, DISPLAY_STATUSES, FILTERS, IMPORTANCE_VALUES, KANBAN_COLUMNS, matchesPreset,
  PRIORITIES, STATUSES, todayKey, type DisplayStatus, type Preset, type SortKey, type Task,
} from "../../lib/taskStats";
import { ChartCanvas } from "../Chart";
import { ModulePage } from "../ModulePage";
import { useTheme, type Theme } from "../theme";
import { Modal, Skeleton, useToast } from "../ui";
import { isoToLocalInput, localInputToIso, taskReminderInitial, TaskReminderFields } from "../notify/ReminderFields";
import { maxDate, MIN_DATE, validateReminder, validateTaskDates } from "../../lib/taskValidation";

// TASKS: the original Habit Flow tasks screen (header, 5 KPI cards, filters + status donut + priority bars, search/sort, task rows).

const STATUS_CHIP: Record<string, string> = { "Не начато": "tk-chip-status-todo", "В работе": "tk-chip-status-progress", "На проверке": "tk-chip-status-review", "Завершено": "tk-chip-status-done", "Просрочено": "tk-chip-status-overdue" };
const PRIORITY_CHIP: Record<string, string> = { "Критический": "tk-chip-priority-critical", "Высокий": "tk-chip-priority-high", "Средний": "tk-chip-priority-medium", "Низкий": "tk-chip-priority-low", "Очень низкий": "tk-chip-priority-verylow", "Без приоритета": "tk-chip-priority-none" };

const neutral = (t: Theme) => (t === "light" ? "#8A8098" : "#796F89");
const neutralBg = (t: Theme) => (t === "light" ? "#E9E2F7" : "#28203D");
const statusColor = (s: string, t: Theme) => ({ "В работе": "#8D6AE6", "На проверке": "#63B3DA", "Завершено": "#59C7A6", "Просрочено": "#D95687" } as Record<string, string>)[s] ?? neutral(t);
const priorityColor = (p: string, t: Theme) => ({ "Критический": "#D95687", "Высокий": "#D6AA47", "Средний": "#8D6AE6", "Низкий": "#63B3DA", "Очень низкий": "#59C7A6" } as Record<string, string>)[p] ?? neutral(t);

const dm = (d: string | null) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}` : null);

export function TasksPage() {
  return <ModulePage id="TASKS">{({ denied }) => <TasksView denied={denied} />}</ModulePage>;
}

function TasksView({ denied }: { denied: () => void }) {
  const toast = useToast();
  const [tasks, setTasksState] = useState<Task[] | null>(null);
  const tasksRef = useRef<Task[]>([]);   // freshest list, readable synchronously (quick consecutive clicks)
  const setTasks = useCallback((t: Task[]) => { tasksRef.current = t; setTasksState(t); }, []);
  const [pendingIds, setPendingIds] = useState<Record<string, true>>({});
  const [failedIds, setFailedIds] = useState<Record<string, true>>({});
  const [preset, setPreset] = useState<Preset>(() => {
    const f = new URLSearchParams(window.location.search).get("filter");
    return FILTERS.some((x) => x.key === f) ? (f as Preset) : "all";
  });
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("dueDate");
  const [modal, setModal] = useState<{ kind: "edit"; task: Task | null } | { kind: "delete"; task: Task } | null>(null);
  const [menu, setMenu] = useState<{ task: Task; top: number; left: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const before = useRef<Record<string, string>>({});   // task id -> status right before it was last checked (to restore on uncheck)
  const today = todayKey();

  const fail = useCallback((e: unknown) => {
    if (e instanceof ModuleError && e.kind === "no_access") { denied(); return; }
    toast(e instanceof Error ? e.message : "Не получилось сохранить.", true);
  }, [denied, toast]);

  const refresh = useCallback(async () => {
    try { setTasks(await loadTasks()); } catch (e) { fail(e); setTasksState((t) => t ?? []); }
  }, [fail, setTasks]);
  useEffect(() => { void refresh(); }, [refresh]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const t = setTimeout(() => document.addEventListener("click", close), 0);
    return () => { clearTimeout(t); document.removeEventListener("click", close); };
  }, [menu]);

  const list = tasks ?? [];
  const stats = useMemo(() => computeStats(list, today), [list, today]);
  const visible = useMemo(() => applyFilters(list, { preset, search, sort }, today), [list, preset, search, sort, today]);

  async function toggle(t: Task) {
    const next = t.completed ? (before.current[t.task_id] && before.current[t.task_id] !== "Завершено" ? before.current[t.task_id] : "Не начато") : "Завершено";
    if (!t.completed) before.current[t.task_id] = t.status;
    const snapshot = tasksRef.current.find((x) => x.task_id === t.task_id);
    // optimistic, mirroring what the database trigger does (completed <=> status, kanban Готово)
    setTasks(tasksRef.current.map((x) => x.task_id !== t.task_id ? x : next === "Завершено"
      ? { ...x, status: "Завершено", completed: true, kanban: "Готово" }
      : { ...x, status: next as Task["status"], completed: false, kanban: x.kanban === "Готово" ? "Бэклог" : x.kanban }));
    setPendingIds((p) => ({ ...p, [t.task_id]: true }));
    setFailedIds((f) => { const { [t.task_id]: _d, ...r } = f; void _d; return r; });
    try { await setTaskStatus(t.task_id, next); void refresh(); } catch (e) {
      if (snapshot) setTasks(tasksRef.current.map((x) => (x.task_id === t.task_id ? snapshot : x)));
      setFailedIds((f) => ({ ...f, [t.task_id]: true }));
      fail(e);
    } finally {
      setPendingIds((p) => { const { [t.task_id]: _d, ...r } = p; void _d; return r; });
    }
  }

  async function run(action: () => Promise<void>, ok?: string) {
    if (flight.current) return;       // a second click while the first save is running is ignored
    flight.current = true;
    setBusy(true);
    try { await action(); await refresh(); setModal(null); if (ok) toast(ok); } catch (e) { fail(e); } finally { flight.current = false; setBusy(false); }
  }
  const nextSort = () => list.reduce((m, t) => Math.max(m, t.sort_order), 0) + 1;

  if (tasks === null) return <Skeleton />;
  const { kpi } = stats;

  return (
    <div className="dashboard-content">
      <section className="panel tk-header-panel">
        <div className="tk-header-text">
          <div className="tk-title">ЗАДАЧИ</div>
          <div className="tk-subtitle">Планируйте, расставляйте приоритеты и контролируйте дедлайны.</div>
        </div>
        <button className="btn-primary" type="button" onClick={() => setModal({ kind: "edit", task: null })}>+ Новая задача</button>
      </section>

      <section className="tk-kpi-row">
        <div className="tk-kpi-card tk-kpi-violet"><div className="tk-kpi-label">Всего задач</div><div className="tk-kpi-value">{kpi.total}</div></div>
        <div className="tk-kpi-card tk-kpi-blue"><div className="tk-kpi-label">Активные</div><div className="tk-kpi-value">{kpi.active}</div></div>
        <div className="tk-kpi-card tk-kpi-amber"><div className="tk-kpi-label">На сегодня</div><div className="tk-kpi-value">{kpi.today}</div></div>
        <div className="tk-kpi-card tk-kpi-pink"><div className="tk-kpi-label">Просрочено</div><div className="tk-kpi-value">{kpi.overdue}</div></div>
        <div className="tk-kpi-card tk-kpi-mint"><div className="tk-kpi-label">Выполнено</div><div className="tk-kpi-value">{kpi.completed}</div></div>
      </section>

      <section className="tk-dashboard-row">
        <div className="panel tk-filters-panel">
          <div className="panel-title">ФИЛЬТРЫ</div>
          <div className="tk-filter-list">
            {FILTERS.map((f) => (
              <div key={f.key} className={`tk-filter-chip${preset === f.key ? " active" : ""}`} role="button" tabIndex={0} onClick={() => setPreset(f.key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPreset(f.key); } }}>
                <span>{f.label}</span><span className="tk-filter-count">{list.filter((t) => matchesPreset(t, f.key, today)).length}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="panel tk-chart-panel">
          <div className="panel-title">СТАТУС ЗАДАЧ</div>
          <div className="tk-donut-wrap">
            <ChartCanvas build={(t) => statusConfig(DISPLAY_STATUSES.map((s) => stats.statusCounts[s] || 0), t)} />
            <div className="tk-donut-center">{kpi.active}</div>
          </div>
          <TkLegend counts={stats.statusCounts} />
        </div>
        <div className="panel tk-chart-panel">
          <div className="panel-title">ПРИОРИТЕТЫ</div>
          <div className="tk-bar-wrap"><ChartCanvas build={(t) => priorityConfig(PRIORITIES.map((p) => stats.priorityCounts[p] || 0), t)} /></div>
        </div>
      </section>

      <section className="panel tk-toolbar-panel">
        <input className="tk-search-input" type="text" placeholder="Поиск по названию и описанию…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Поиск" />
        <select className="tk-sort-select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Сортировка">
          <option value="dueDate">По дедлайну</option>
          <option value="priority">По приоритету</option>
          <option value="newest">Сначала новые</option>
          <option value="oldest">Сначала старые</option>
        </select>
      </section>

      <section className="panel tk-list-panel">
        <div className="grid-header-row"><div className="panel-title">СПИСОК ЗАДАЧ</div></div>
        {list.length === 0 ? (
          <div className="empty-state">
            <div className="empty-emoji">✅</div>
            <div>Всё чисто</div>
            <div className="tk-empty-sub">Создайте первую задачу, чтобы начать планирование.</div>
            <button className="btn-primary" type="button" style={{ marginTop: 14 }} onClick={() => setModal({ kind: "edit", task: null })}>+ Новая задача</button>
          </div>
        ) : visible.length === 0 ? (
          <div className="empty-state"><div>Ничего не найдено</div></div>
        ) : (
          <div className="tk-list-scroll">
            <div className="tk-list">
              {visible.map((t) => {
                const ds = displayStatus(t, today);
                const left = daysLeft(t, today);
                const cls = ["tk-task-row", t.completed && "tk-completed", pendingIds[t.task_id] && "tk-pending", failedIds[t.task_id] && "tk-save-failed"].filter(Boolean).join(" ");
                return (
                  <div className={cls} key={t.task_id}>
                    <div className={`tk-check${t.completed ? " tk-checked" : ""}`} role="checkbox" aria-checked={t.completed} aria-label={t.title} tabIndex={0} onClick={() => toggle(t)} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); void toggle(t); } }}>{t.completed ? "✓" : ""}</div>
                    <div className="tk-task-title-block" style={{ cursor: "pointer" }} onClick={() => setModal({ kind: "edit", task: t })}>
                      <div className="tk-task-title">{t.title}</div>
                      {t.description && <div className="tk-task-desc">{t.description}</div>}
                    </div>
                    <Chip text={ds} cls={STATUS_CHIP[ds] ?? "tk-chip-status-todo"} />
                    <Chip text={t.priority} cls={PRIORITY_CHIP[t.priority] ?? "tk-chip-priority-none"} />
                    <div className="tk-owner">{t.owner || "—"}</div>
                    <DateCell d={t.start_date} />
                    <DateCell d={t.due_date} />
                    <div className={`tk-days-left${t.completed ? " tk-days-done" : left === null ? "" : left < 0 ? " tk-days-overdue" : left === 0 ? " tk-days-today" : ""}`}>{t.completed ? "✓" : left === null ? "—" : left}</div>
                    <Chip text={t.kanban} cls="tk-chip-kanban" />
                    <Chip text={t.importance} cls={t.importance === "Важно" ? "tk-chip-importance-high" : "tk-chip-importance-low"} />
                    <button className="tk-row-menu-btn" type="button" aria-label={`Действия: ${t.title}`} onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ task: t, top: r.bottom + 4, left: Math.max(8, r.right - 150) }); }}>⋯</button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {menu && (
        <div className="row-context-menu" style={{ top: menu.top, left: menu.left }} onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => { setMenu(null); setModal({ kind: "edit", task: menu.task }); }}>Редактировать</button>
          <button type="button" className="danger" onClick={() => { setMenu(null); setModal({ kind: "delete", task: menu.task }); }}>Удалить</button>
        </div>
      )}

      {modal?.kind === "edit" && (
        <TaskModal task={modal.task} busy={busy} onClose={() => setModal(null)}
          onSave={(input) => run(() => (modal.task ? updateTask(modal.task.task_id, input) : addTask(input, nextSort())), "Сохранено")} />
      )}
      {modal?.kind === "delete" && (
        <Modal title="Удалить задачу?" onClose={() => setModal(null)}
          actions={<><button className="btn-secondary" type="button" onClick={() => setModal(null)}>Отмена</button><button className="btn-danger" type="button" disabled={busy} onClick={() => run(() => deleteTask(modal.task.task_id), "Задача удалена")}>Удалить</button></>}>
          <div className="modal-text">«{modal.task.title}» будет удалена. Это действие нельзя отменить.</div>
        </Modal>
      )}
    </div>
  );
}

function Chip({ text, cls }: { text: string; cls: string }) {
  return <span className={`tk-chip ${cls}`}><span className="tk-chip-dot" /><span>{text}</span></span>;
}
function DateCell({ d }: { d: string | null }) {
  const t = dm(d);
  return <div className={`tk-date-text${t ? "" : " tk-date-empty"}`}>{t ?? "—"}</div>;
}

function TkLegend({ counts }: { counts: Record<string, number> }) {
  const [theme] = useTheme();
  return (
    <div className="tk-legend">
      {DISPLAY_STATUSES.map((s) => <div className="tk-legend-item" key={s}><span className="tk-legend-dot" style={{ background: statusColor(s, theme) }} /><span>{s}</span><span className="tk-legend-count">{counts[s] || 0}</span></div>)}
    </div>
  );
}

function statusConfig(data: number[], theme: Theme): ChartConfiguration {
  return {
    type: "doughnut",
    data: { labels: [...DISPLAY_STATUSES], datasets: [{ data, backgroundColor: DISPLAY_STATUSES.map((s: DisplayStatus) => statusColor(s, theme)), borderWidth: 0 }] },
    options: { cutout: "70%", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: true } }, animation: { duration: 250 } } as ChartConfiguration["options"],
  };
}

function priorityConfig(data: number[], theme: Theme): ChartConfiguration {
  return {
    type: "bar",
    data: { labels: [...PRIORITIES], datasets: [{ data, backgroundColor: PRIORITIES.map((p) => priorityColor(p, theme)), borderRadius: 4, maxBarThickness: 24 }] },
    options: {
      responsive: true, maintainAspectRatio: false, indexAxis: "y",
      scales: { x: { beginAtZero: true, ticks: { color: neutral(theme), precision: 0 }, grid: { color: neutralBg(theme) } }, y: { ticks: { color: neutral(theme) }, grid: { display: false } } },
      plugins: { legend: { display: false } }, animation: { duration: 250 },
    },
  };
}

/** the original task modal; also used by TODAY (quick task) and WEEK (add task to a day) */
export function TaskModal({ task, busy, onSave, onClose, defaultDue = "", title }: { task: Task | null; busy: boolean; onSave(i: TaskInput): void; onClose(): void; defaultDue?: string; title?: string }) {
  const [f, setF] = useState<TaskInput>({
    title: task?.title ?? "", description: task?.description ?? "", status: task?.status ?? "Не начато", priority: task?.priority ?? "Средний",
    owner: task?.owner ?? "", start_date: task?.start_date ?? "", due_date: task ? (task.due_date ?? "") : defaultDue, kanban: task?.kanban ?? "Бэклог", importance: task?.importance ?? "Важно",
  });
  const set = (k: keyof TaskInput) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const [rem, setRem] = useState(() => taskReminderInitial(task));
  const today = todayKey();
  const dateErr = validateTaskDates({ start: f.start_date, due: f.due_date }, { today, original: task ? { start: task.start_date, due: task.due_date } : null });
  const remErr = validateReminder(rem.enabled, rem.at, rem.before, !!f.due_date, Date.now(), task ? isoToLocalInput(task.reminder_at) : "");
  const valid = !!f.title.trim() && !dateErr.start && !dateErr.due && !remErr.at && !remErr.before;
  const save = () => { if (valid) onSave({ ...f, reminder_enabled: rem.enabled, reminder_at: localInputToIso(rem.at), reminder_before_days: rem.before === "" ? null : Number(rem.before) }); };
  return (
    <Modal title={title ?? (task ? "Редактировать задачу" : "Новая задача")} wide onClose={onClose}
      actions={<><button className="btn-secondary" type="button" onClick={onClose}>Отмена</button><button className="btn-primary" type="button" disabled={busy || !valid} onClick={save}>Сохранить</button></>}>
      <div className="modal-field"><label htmlFor="tkTitle">Название *</label><input id="tkTitle" type="text" maxLength={200} placeholder="Например: Подготовить презентацию" autoFocus value={f.title} onChange={set("title")} /></div>
      <div className="modal-field"><label htmlFor="tkDesc">Описание</label><textarea id="tkDesc" className="tk-textarea" maxLength={2000} placeholder="Необязательно" value={f.description} onChange={set("description")} /></div>
      <div className="tk-modal-grid">
        <div className="modal-field"><label htmlFor="tkStatus">Статус</label><select id="tkStatus" value={f.status} onChange={set("status")}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="modal-field"><label htmlFor="tkPrio">Приоритет</label><select id="tkPrio" value={f.priority} onChange={set("priority")}>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="modal-field"><label htmlFor="tkOwner">Ответственный</label><input id="tkOwner" type="text" maxLength={80} placeholder="Вы" value={f.owner} onChange={set("owner")} /></div>
        <div className="modal-field"><label htmlFor="tkKanban">Kanban</label><select id="tkKanban" value={f.kanban} onChange={set("kanban")}>{KANBAN_COLUMNS.map((s) => <option key={s}>{s}</option>)}</select></div>
        <div className="modal-field"><label htmlFor="tkStart">Начальная дата</label><input id="tkStart" type="date" min={MIN_DATE} max={maxDate(today)} value={f.start_date} aria-invalid={!!dateErr.start} aria-describedby={dateErr.start ? "tkStartErr" : undefined} onChange={set("start_date")} />{dateErr.start && <div id="tkStartErr" className="field-error" role="alert">{dateErr.start}</div>}</div>
        <div className="modal-field"><label htmlFor="tkDue">Дедлайн</label><input id="tkDue" type="date" min={task ? MIN_DATE : (f.start_date && f.start_date > today ? f.start_date : today)} max={maxDate(today)} value={f.due_date} aria-invalid={!!dateErr.due} aria-describedby={dateErr.due ? "tkDueErr" : undefined} onChange={set("due_date")} />{dateErr.due && <div id="tkDueErr" className="field-error" role="alert">{dateErr.due}</div>}</div>
      </div>
      <div className="modal-field">
        <label>Важность</label>
        <div className="tk-importance-toggle">
          {IMPORTANCE_VALUES.map((v) => <button type="button" key={v} className={`tk-importance-option${f.importance === v ? " active" : ""}`} onClick={() => setF({ ...f, importance: v })}>{v}</button>)}
        </div>
      </div>
      <TaskReminderFields value={rem} onChange={setRem} hasDue={!!f.due_date} errors={remErr} />
    </Modal>
  );
}
