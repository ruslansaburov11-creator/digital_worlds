import { useFreshness } from "../useFreshness";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import { computeStats, daysInMonth } from "../../lib/habitStats";
import { addHabit, dateKey, HabitsError, loadHabits, loadMonthLogs, setActive, setDone, updateHabit, type Habit, type HabitInput } from "../../lib/habitsApi";
import { ChartCanvas } from "../Chart";
import { ModulePage } from "../ModulePage";
import { useHeaderSettings } from "../Shell";
import { chartNeutrals, type Theme } from "../theme";
import { Modal, Skeleton, useToast } from "../ui";
import { HabitReminderFields, habitReminderInitial } from "../notify/ReminderFields";

// HABITS: the original Habit Flow screen — month card with KPI, month-progress line, overall donut + TOP-5, daily bars,
// and the week-coloured habit grid with the right-hand %, streak, best, total columns. Same markup / class names as
// the original so the original stylesheet drives it. The numbers come from habitStats.ts (verified against StatsService.gs).

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const MONTHS_GEN = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const WEEK_COLORS = ["#D95687", "#8D6AE6", "#63B3DA", "#59C7A6"];
const EXTRA_COLOR = "#D6AA47";
const TOP_COLORS = ["#D95687", "#8D6AE6", "#63B3DA", "#59C7A6", "#D6AA47"];
const PRESETS: HabitInput[] = [{ emoji: "💧", name: "Вода", target: 28 }, { emoji: "🏃", name: "Спорт", target: 12 }, { emoji: "📚", name: "Чтение", target: 20 }];

const weekGroup = (d: number) => (d <= 7 ? 0 : d <= 14 ? 1 : d <= 21 ? 2 : d <= 28 ? 3 : 4);
const weekColor = (d: number) => (weekGroup(d) === 4 ? EXTRA_COLOR : WEEK_COLORS[weekGroup(d)]);
const weekClass = (d: number) => (weekGroup(d) === 4 ? "week-extra" : `week-${weekGroup(d)}`);
const DAY_LABELS = Array.from({ length: 31 }, (_, i) => String(i + 1));

export function HabitsPage() {
  return <ModulePage id="HABITS">{({ denied }) => <HabitsView denied={denied} />}</ModulePage>;
}

function HabitsView({ denied }: { denied: () => void }) {
  const toast = useToast();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [habits, setHabits] = useState<Habit[] | null>(null);
  const [logs, setLogsState] = useState<Record<string, Set<number>>>({});
  const logsRef = useRef<Record<string, Set<number>>>({});          // freshest state, readable synchronously (rapid clicks)
  const setLogs = useCallback((l: Record<string, Set<number>>) => { logsRef.current = l; setLogsState(l); }, []);
  const [pending, setPending] = useState<Record<string, number>>({});
  const [failed, setFailed] = useState<Record<string, true>>({});
  const queues = useRef<Record<string, Promise<void>>>({});
  const seqs = useRef<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const [modal, setModal] = useState<{ kind: "habit"; habit: Habit | null } | { kind: "delete"; habit: Habit } | { kind: "settings" } | null>(null);
  const [menu, setMenu] = useState<{ habit: Habit; top: number; left: number } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useHeaderSettings(() => setModal({ kind: "settings" }));

  const fresh = useFreshness();
  const reload = useCallback(async () => {
    const isFresh = fresh.begin();
    try {
      const [h, l] = await Promise.all([loadHabits(), loadMonthLogs(year, month)]);
      if (!alive.current || !isFresh()) return;
      setHabits(h);
      setLogs(l);
    } catch (e) {
      if (e instanceof HabitsError && e.kind === "no_access") denied();
      else toast(e instanceof Error ? e.message : "Ошибка загрузки.", true);
      setHabits((h) => h ?? []);
    }
  }, [year, month, setLogs, denied, toast, fresh]);
  useEffect(() => { void reload(); }, [reload]);

  const active = useMemo(() => (habits ?? []).filter((h) => h.active), [habits]);
  const archived = useMemo(() => (habits ?? []).filter((h) => !h.active), [habits]);
  const stats = useMemo(() => computeStats(active, logs, year, month), [active, logs, year, month]);
  const dim = daysInMonth(year, month);
  const top = useMemo(() => active.map((h) => ({ h, p: stats.habits[h.habit_id].percent })).sort((a, b) => b.p - a.p).slice(0, 5), [active, stats]);
  const nextSort = () => (habits ?? []).reduce((m, h) => Math.max(m, h.sort_order), 0) + 1;

  function cellKey(habitId: string, day: number) { return `${habitId}|${dateKey(year, month, day)}`; }

  function toggle(h: Habit, day: number) {
    if (day > stats.asOfDay) return;                          // the database refuses future days
    fresh.edit();
    const was = logsRef.current[h.habit_id]?.has(day) ?? false;
    const next = new Set(logsRef.current[h.habit_id] ?? []);
    if (was) next.delete(day); else next.add(day);
    setLogs({ ...logsRef.current, [h.habit_id]: next });       // optimistic: the grid, KPIs and charts answer instantly
    const key = cellKey(h.habit_id, day);
    const mySeq = (seqs.current[key] ?? 0) + 1;
    seqs.current[key] = mySeq;
    setFailed((f) => { const { [key]: _drop, ...rest } = f; void _drop; return rest; });
    setPending((p) => ({ ...p, [key]: (p[key] ?? 0) + 1 }));
    const [y, m] = [year, month];
    // writes of one cell run one after another, so the last click is the one that stays
    queues.current[key] = (queues.current[key] ?? Promise.resolve()).then(async () => {
      try {
        await setDone(h.habit_id, dateKey(y, m, day), !was);
      } catch (e) {
        if (e instanceof HabitsError && e.kind === "no_access") denied();
        if (!alive.current) return;
        if (seqs.current[key] === mySeq && y === year && m === month) {
          const back = new Set(logsRef.current[h.habit_id] ?? []);
          if (was) back.add(day); else back.delete(day);
          setLogs({ ...logsRef.current, [h.habit_id]: back });
        }
        setFailed((f) => ({ ...f, [key]: true }));
        toast(e instanceof Error ? e.message : "Не получилось сохранить.", true);
      } finally {
        if (alive.current) setPending((p) => { const n = (p[key] ?? 1) - 1; const { [key]: _x, ...rest } = p; void _x; return n > 0 ? { ...rest, [key]: n } : rest; });
      }
    });
  }

  async function run(action: () => Promise<void>, ok?: string) {
    if (flight.current) return;       // a second click while the first save is running is ignored
    flight.current = true;
    setBusy(true);
    try { await action(); await reload(); setModal(null); if (ok) toast(ok); }
    catch (e) { toast(e instanceof Error ? e.message : "Не получилось сохранить.", true); }
    finally { flight.current = false; setBusy(false); }
  }

  const shift = (d: number) => { const t = new Date(year, month - 1 + d, 1); setYear(t.getFullYear()); setMonth(t.getMonth() + 1); };
  const years = useMemo(() => { const y0 = new Date().getFullYear(); const out: number[] = []; for (let y = Math.min(y0 - 5, year); y <= Math.max(y0 + 5, year); y++) out.push(y); return out; }, [year]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const t = setTimeout(() => document.addEventListener("click", close), 0);
    return () => { clearTimeout(t); document.removeEventListener("click", close); };
  }, [menu]);

  // on a phone the 31-day grid is wider than the screen: bring TODAY into view (once per month shown)
  const hasGrid = habits !== null && active.length > 0;
  useEffect(() => {
    const box = gridRef.current;
    if (!box || !hasGrid || box.scrollWidth <= box.clientWidth) return;
    const now = new Date();
    if (year !== now.getFullYear() || month !== now.getMonth() + 1) { box.scrollLeft = 0; return; }
    const cell = box.querySelectorAll<HTMLElement>(".habit-row")[0]?.querySelectorAll<HTMLElement>(".day-cell")[now.getDate() - 1];
    // the name column is sticky: centre today in the space that remains to its right
    const sticky = box.querySelector<HTMLElement>(".habit-row .cell-habit")?.offsetWidth ?? 0;
    if (cell) box.scrollLeft = Math.max(0, cell.offsetLeft - sticky - (box.clientWidth - sticky) / 2 + cell.offsetWidth / 2);
  }, [hasGrid, year, month]);

  if (habits === null) return <Skeleton rows={3} />;

  const { kpi } = stats;
  return (
    <div className="dashboard-content">
      <section className="top-row">
        <div className="panel period-kpi-panel">
          <div className="period-nav">
            <button className="period-btn" type="button" aria-label="Предыдущий месяц" onClick={() => shift(-1)}>‹</button>
            <div className="period-display">
              <div className="period-month">{MONTHS[month - 1]}</div>
              <select className="period-year-select" aria-label="Год" value={year} onChange={(e) => setYear(Number(e.target.value))}>{years.map((y) => <option key={y} value={y}>{y}</option>)}</select>
            </div>
            <button className="period-btn" type="button" aria-label="Следующий месяц" onClick={() => shift(1)}>›</button>
          </div>
          <div className="kpi-grid">
            <div className="kpi-card kpi-pink"><div className="kpi-top"><span className="kpi-icon">✓</span><span className="kpi-label">Выполнено</span></div><div className="kpi-value">{kpi.done}</div></div>
            <div className="kpi-card kpi-violet"><div className="kpi-top"><span className="kpi-icon">○</span><span className="kpi-label">Осталось</span></div><div className="kpi-value">{kpi.remaining}</div></div>
            <div className="kpi-card kpi-blue"><div className="kpi-top"><span className="kpi-icon">📅</span><span className="kpi-label">Дней</span></div><div className="kpi-value">{kpi.days}</div></div>
            <div className="kpi-card kpi-mint"><div className="kpi-top"><span className="kpi-icon">◎</span><span className="kpi-label">Прогресс</span></div><div className="kpi-value">{kpi.progress}%</div></div>
          </div>
        </div>

        <div className="panel chart-panel">
          <div className="panel-title">ПРОГРЕСС МЕСЯЦА</div>
          <div className="chart-wrap"><ChartCanvas build={(t) => lineConfig(stats.daily.map((d) => (d.inMonth ? d.percent : null)), t)} /></div>
        </div>

        <div className="panel donut-top-panel">
          <div className="donut-block">
            <div className="panel-title">ОБЩИЙ ПРОГРЕСС</div>
            <div className="donut-wrap">
              <ChartCanvas build={(t) => donutConfig(kpi.progress, t)} />
              <div className="donut-center">{kpi.progress}%</div>
            </div>
          </div>
          <div className="top-habits-block">
            <div className="panel-title">ТОП-5 ПРИВЫЧЕК МЕСЯЦА</div>
            <div className="top-habits-list">
              {top.length === 0 ? <div style={{ padding: "12px 0", color: "var(--text-muted)", fontSize: 12 }}>Пока нет данных</div> : top.map(({ h, p }, i) => (
                <div className="top-habit-row" key={h.habit_id}>
                  <div className="top-habit-name">{h.emoji} {h.name}</div>
                  <div className="top-habit-bar-track"><div className="top-habit-bar-fill" style={{ width: `${Math.max(0, Math.min(100, p))}%`, background: TOP_COLORS[i % TOP_COLORS.length] }} /></div>
                  <div className="top-habit-pct">{p}%</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="panel daily-stats-panel">
        <div className="panel-title">ЕЖЕДНЕВНАЯ СТАТИСТИКА</div>
        <div className="chart-wrap daily-chart-wrap"><ChartCanvas build={(t) => barConfig(stats.daily.map((d) => (d.inMonth ? d.percent ?? 0 : 0)), t)} /></div>
      </section>

      <section className="panel grid-panel">
        <div className="grid-header-row">
          <div className="panel-title">ПРИВЫЧКИ</div>
          <button className="btn-primary" type="button" onClick={() => setModal({ kind: "habit", habit: null })}>+ Добавить привычку</button>
        </div>
        {active.length === 0 ? (
          <div className="empty-state">
            <div className="empty-emoji">✨</div>
            <div>Добавьте первую привычку</div>
            <div style={{ marginTop: 14 }}><button className="btn-secondary" type="button" disabled={busy} onClick={() => run(async () => { let s = nextSort(); for (const p of PRESETS) await addHabit(p, s++); }, "Добавлено 3 примера")}>Добавить 3 примера</button></div>
          </div>
        ) : (
          <div className="grid-scroll" ref={gridRef}>
            <div className="habit-grid">
              <div className="grid-row week-label-row">
                <div /><div />
                {([[1, 7, 0], [8, 14, 1], [15, 21, 2], [22, 28, 3], [29, 31, 4]] as const).map(([a, b, g]) => (
                  <div key={g} className={`week-label-cell ${g === 4 ? "week-extra" : `week-${g}`}`} style={{ gridColumn: `span ${b - a + 1}` }}>{g === 4 ? "ДОП. ДНИ" : `${g + 1} НЕДЕЛЯ`}</div>
                ))}
                <div /><div /><div /><div />
              </div>
              <div className="grid-row day-number-row">
                <div /><div />
                {DAY_LABELS.map((l, i) => {
                  const d = i + 1;
                  return <div key={d} className={`day-number-cell${d > dim ? " out-of-month" : ""}${[7, 14, 21, 28].includes(d) ? " week-divider" : ""}`}>{d <= dim ? l : ""}</div>;
                })}
                {["%", "Серия", "Лучш.", "Всего"].map((l) => <div key={l} className="day-number-cell">{l}</div>)}
              </div>
              {active.map((h) => {
                const s = stats.habits[h.habit_id];
                const done = logs[h.habit_id] ?? new Set<number>();
                return (
                  <div className="grid-row habit-row" key={h.habit_id} data-habit-id={h.habit_id}>
                    <div className="cell-habit">
                      <span className="habit-emoji">{h.emoji}</span>
                      <span className="habit-name">{h.name}</span>
                      <button className="habit-row-menu-btn" type="button" aria-label={`Действия: ${h.name}`} onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ habit: h, top: r.bottom + 4, left: Math.max(8, r.right - 150) }); }}>⋯</button>
                    </div>
                    <div className="cell-target">{h.target > 0 ? h.target : "—"}</div>
                    {DAY_LABELS.map((_, i) => {
                      const d = i + 1;
                      const out = d > dim;
                      const isDone = !out && done.has(d);
                      const key = cellKey(h.habit_id, d);
                      const future = !out && d > stats.asOfDay;
                      const cls = ["day-cell", weekClass(d), out && "out-of-month", [7, 14, 21, 28].includes(d) && "week-divider", isDone && "done", !out && failed[key] && "save-failed", !out && !failed[key] && pending[key] && "pending", future && "future"].filter(Boolean).join(" ");
                      return (
                        <div key={d} className={cls} role={out ? undefined : "checkbox"} aria-checked={out ? undefined : isDone} aria-label={out ? undefined : `${h.name}, ${d} ${MONTHS_GEN[month - 1]}`} aria-disabled={future || undefined} tabIndex={out || future ? -1 : 0}
                          onClick={out ? undefined : () => toggle(h, d)}
                          onKeyDown={out ? undefined : (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle(h, d); } }}>
                          {isDone ? "✓" : ""}
                        </div>
                      );
                    })}
                    <div className="cell-summary summary-percent">{s.percent}%</div>
                    <div className="cell-summary">{s.currentStreak}</div>
                    <div className="cell-summary">{s.bestStreak}</div>
                    <div className="cell-summary">{s.completed}/{s.possible}</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {menu && (
        <div className="row-context-menu" style={{ top: menu.top, left: menu.left }} onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => { setMenu(null); setModal({ kind: "habit", habit: menu.habit }); }}>Редактировать</button>
          <button type="button" className="danger" onClick={() => { setMenu(null); setModal({ kind: "delete", habit: menu.habit }); }}>Удалить</button>
        </div>
      )}

      {modal?.kind === "habit" && (
        <HabitModal habit={modal.habit} busy={busy} onClose={() => setModal(null)}
          onSave={(i) => run(() => (modal.habit ? updateHabit(modal.habit.habit_id, i) : addHabit(i, nextSort())), "Сохранено")} />
      )}
      {modal?.kind === "delete" && (
        <Modal title="Удалить привычку?" onClose={() => setModal(null)}
          actions={<><button className="btn-secondary" type="button" onClick={() => setModal(null)}>Отмена</button><button className="btn-danger" type="button" disabled={busy} onClick={() => run(() => setActive(modal.habit.habit_id, false), "Привычка удалена")}>Удалить</button></>}>
          <div className="modal-text">«{modal.habit.emoji} {modal.habit.name}» уйдёт в удалённые. Отметки сохранятся — привычку можно восстановить в настройках ⚙️.</div>
        </Modal>
      )}
      {modal?.kind === "settings" && (
        <Modal title="Настройки" wide onClose={() => setModal(null)} actions={<button className="btn-primary" type="button" onClick={() => setModal(null)}>Готово</button>}>
          <div className="modal-field">
            <label>Удалённые привычки</label>
            <div className="archived-list">
              {archived.length === 0 ? <div className="archived-empty">Удалённых привычек нет</div> : archived.map((h) => (
                <div className="archived-row" key={h.habit_id}>
                  <span className="archived-emoji">{h.emoji}</span>
                  <span className="archived-name">{h.name}</span>
                  <button className="archived-restore-btn" type="button" disabled={busy} onClick={() => run(() => setActive(h.habit_id, true, nextSort()), "Привычка восстановлена").then(() => setModal({ kind: "settings" }))}>Восстановить</button>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

export function HabitModal({ habit, busy, onSave, onClose }: { habit: Habit | null; busy: boolean; onSave(i: HabitInput): void; onClose(): void }) {
  const [emoji, setEmoji] = useState(habit?.emoji ?? "");
  const [name, setName] = useState(habit?.name ?? "");
  const [target, setTarget] = useState(String(habit?.target ?? 20));
  const [rem, setRem] = useState(() => habitReminderInitial(habit));
  const submit = () => {
    if (!name.trim()) return;
    onSave({
      emoji: emoji.trim() || "⭐", name, target: Number(target),
      reminder_enabled: rem.enabled, reminder_time: rem.time, reminder_days: rem.days, reminder_repeat_minutes: rem.repeat ? Number(rem.repeat) : null,
    });
  };
  return (
    <Modal title={habit ? "Редактировать привычку" : "Новая привычка"} onClose={onClose}
      actions={<><button className="btn-secondary" type="button" onClick={onClose}>Отмена</button><button className="btn-primary" type="button" disabled={busy || !name.trim()} onClick={submit}>Сохранить</button></>}>
      <div className="modal-field"><label htmlFor="hEmoji">Emoji</label><input id="hEmoji" type="text" maxLength={8} placeholder="⭐" value={emoji} onChange={(e) => setEmoji(e.target.value)} /></div>
      <div className="modal-field"><label htmlFor="hName">Название</label><input id="hName" type="text" maxLength={60} placeholder="Например: Чтение 10 страниц" autoFocus value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") submit(); }} /></div>
      <div className="modal-field"><label htmlFor="hTarget">Цель на месяц (раз)</label><input id="hTarget" type="number" min={0} max={366} placeholder="20" value={target} onChange={(e) => setTarget(e.target.value)} /></div>
      <HabitReminderFields value={rem} onChange={setRem} />
    </Modal>
  );
}

// ---- original Chart.js configurations (Scripts.html: lineChartOptions / barChartOptions / initCharts) ----

function lineConfig(data: Array<number | null>, theme: Theme): ChartConfiguration {
  const n = chartNeutrals(theme);
  return {
    type: "line",
    data: { labels: DAY_LABELS, datasets: [{ data, borderColor: "#8D6AE6", backgroundColor: "rgba(141,106,230,.18)", fill: true, tension: 0.35, pointRadius: 0, borderWidth: 2, spanGaps: false }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { x: { grid: { color: n.grid }, ticks: { color: n.tick, maxRotation: 0, autoSkip: true, maxTicksLimit: 16 } }, y: { min: 0, max: 100, grid: { color: n.grid }, ticks: { color: n.tick, stepSize: 25 } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.parsed.y}%` } } },
      animation: { duration: 300 },
    },
  };
}

function barConfig(data: number[], theme: Theme): ChartConfiguration {
  const n = chartNeutrals(theme);
  return {
    type: "bar",
    data: { labels: DAY_LABELS, datasets: [{ data, backgroundColor: DAY_LABELS.map((_, i) => weekColor(i + 1)), borderRadius: 4, maxBarThickness: 22 }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { x: { grid: { display: false }, ticks: { color: n.tick, maxRotation: 0, autoSkip: true, maxTicksLimit: 31 } }, y: { min: 0, max: 100, grid: { color: n.grid }, ticks: { color: n.tick, stepSize: 25 } } },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.parsed.y}%` } } },
      animation: { duration: 300 },
    },
  };
}

function donutConfig(progress: number, theme: Theme): ChartConfiguration {
  return {
    type: "doughnut",
    data: { labels: ["Выполнено", "Осталось"], datasets: [{ data: [progress, 100 - progress], backgroundColor: ["#8D6AE6", chartNeutrals(theme).donutEmpty], borderWidth: 0 }] },
    options: { cutout: "74%", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, animation: { duration: 400 } } as ChartConfiguration["options"],
  };
}
