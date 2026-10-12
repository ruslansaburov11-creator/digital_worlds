import { useCallback, useEffect, useMemo, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import { HabitsError, loadHabits, loadLogsBetween, type Habit } from "../../lib/habitsApi";
import { loadTasks, ModuleError } from "../../lib/tasksApi";
import { loadCategories, loadTransactionsBetween } from "../../lib/financeApi";
import { donutDisplay, formatCurrency, type Category, type Tx } from "../../lib/financeStats";
import { todayKey, type Task } from "../../lib/taskStats";
import {
  buildBestDays, buildCumulativeProgress, buildDailyCombined, buildFinanceAgg, buildHabitsAgg, buildTasksAgg, delta, formatDateFull, formatDateShort, isoDaysInRange,
  PERIODS, previousComparablePeriod, resolvePeriod, type PeriodKey,
} from "../../lib/analyticsStats";
import { useAccess } from "../access";
import { ChartCanvas } from "../Chart";
import { DonutCenter, DonutTotal } from "../DonutCenter";
import { ModulePage } from "../ModulePage";
import { chartNeutrals, type Theme } from "../theme";
import { Skeleton } from "../ui";

// ANALYTICS: the original Habit Flow analytics screen — period tabs and navigation, filters, 3 KPI cards with deltas, four charts,
// best days, habit regularity, tasks summary and the finance donut.

interface Raw { habits: Habit[]; done: Record<string, Set<string>>; tasks: Task[]; tx: Tx[]; cats: Category[] }
const signed = (n: number) => `${n >= 0 ? "+" : "−"}${formatCurrency(Math.abs(n))}`;

export function AnalyticsPage() {
  return <ModulePage id="ANALYTICS">{() => <AnalyticsView />}</ModulePage>;
}

function AnalyticsView() {
  const { has } = useAccess();
  const access = useMemo(() => ({ habits: has?.HABITS === true, tasks: has?.TASKS === true, finance: has?.FINANCE === true }), [has]);
  const [periodKey, setPeriodKey] = useState<PeriodKey>("30d");
  const [offset, setOffset] = useState(0);
  const [habitFilter, setHabitFilter] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [raw, setRaw] = useState<Raw | null>(null);
  const [error, setError] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const todayIso = todayKey();

  const period = useMemo(() => resolvePeriod(periodKey, offset, todayIso), [periodKey, offset, todayIso]);
  const cmp = useMemo(() => previousComparablePeriod(period), [period]);

  const load = useCallback(async () => {
    try {
      const [habits, done, tasks, tx, cats] = await Promise.all([
        access.habits ? loadHabits() : Promise.resolve([] as Habit[]),
        access.habits ? loadLogsBetween(cmp.startIso, period.endIso) : Promise.resolve({} as Record<string, Set<string>>),
        access.tasks ? loadTasks() : Promise.resolve([] as Task[]),
        access.finance ? loadTransactionsBetween(period.startIso, period.endIso) : Promise.resolve([] as Tx[]),
        access.finance ? loadCategories() : Promise.resolve([] as Category[]),
      ]);
      setRaw({ habits: habits.filter((h) => h.active), done, tasks, tx, cats });
      setError(false);
    } catch (e) {
      if (!((e instanceof ModuleError || e instanceof HabitsError) && e.kind === "no_access")) setError(true);
    } finally { setLoaded(true); }
  }, [period.startIso, period.endIso, cmp.startIso, access]);
  useEffect(() => { void load(); }, [load]);

  const data = useMemo(() => {
    if (!raw) return null;
    const habits = access.habits ? buildHabitsAgg(raw.habits, raw.done, period.startIso, period.endIso, habitFilter) : null;
    const prevHabits = access.habits ? buildHabitsAgg(raw.habits, raw.done, cmp.startIso, cmp.endIso, habitFilter) : null;
    const tasks = access.tasks ? buildTasksAgg(raw.tasks, period.startIso, period.endIso, todayIso) : null;
    const prevTasks = access.tasks ? buildTasksAgg(raw.tasks, cmp.startIso, cmp.endIso, todayIso) : null;
    const finance = access.finance ? buildFinanceAgg(raw.tx, raw.cats, period.startIso, period.endIso, catFilter) : null;
    const days = isoDaysInRange(period.startIso, period.endIso);
    const combined = buildDailyCombined(days, habits ? habits.dailyMap : {}, tasks ? tasks.dueByDayMap : {});
    return {
      habits, tasks, finance,
      deltas: { habits: habits && prevHabits ? delta(habits.kpi.percent, prevHabits.kpi.percent) : null, tasks: tasks && prevTasks ? delta(tasks.kpi.percent, prevTasks.kpi.percent) : null },
      cumulative: buildCumulativeProgress(combined), best: buildBestDays(combined),
    };
  }, [raw, access, period, cmp, habitFilter, catFilter, todayIso]);

  if (!loaded) return <Skeleton />;
  if (error || !data || !raw) {
    return (
      <div className="dashboard-content">
        <section className="panel an-header-panel"><div><div className="an-title">АНАЛИТИКА</div><div className="an-subtitle">Твой прогресс и динамика в одном месте</div></div></section>
        <div className="panel an-error-panel"><div>Не удалось загрузить аналитику.</div><button className="btn-primary" type="button" style={{ marginTop: 12 }} onClick={() => { setLoaded(false); void load(); }}>Повторить</button></div>
      </div>
    );
  }

  const { habits, tasks, finance } = data;
  const expenseCats = raw.cats.filter((c) => c.type === "expense");
  const dayIsos = isoDaysInRange(period.startIso, period.endIso);
  const dailyLabels = dayIsos.map(formatDateShort);
  const showHabitFilter = access.habits && raw.habits.length > 0;
  const showCatFilter = access.finance && expenseCats.length > 0;
  const deltaView = (d: number | null) => (d === null
    ? <div className="an-kpi-delta an-kpi-delta-neutral">Недостаточно данных для сравнения</div>
    : <div className={`an-kpi-delta ${d > 0 ? "an-kpi-delta-up" : d < 0 ? "an-kpi-delta-down" : "an-kpi-delta-neutral"}`}>{d > 0 ? "▲" : d < 0 ? "▼" : "•"} {d > 0 ? "+" : ""}{d}% к прошлому периоду</div>);
  const donut = finance ? donutDisplay(finance.byCategory) : [];
  const maxDonut = donut.reduce((m, c) => Math.max(m, c.amount), 0);
  const anyProgress = !!habits || !!tasks;

  return (
    <div className="dashboard-content">
      <section className="panel an-header-panel"><div><div className="an-title">АНАЛИТИКА</div><div className="an-subtitle">Твой прогресс и динамика в одном месте</div></div></section>

      <section className="panel an-period-panel">
        <div className="an-period-tabs">
          {PERIODS.map((p) => <button key={p.key} className={`an-period-tab${periodKey === p.key ? " active" : ""}`} type="button" onClick={() => { setPeriodKey(p.key); setOffset(0); }}>{p.label}</button>)}
        </div>
        <div className="an-period-nav">
          <button className="period-btn" type="button" aria-label="Предыдущий период" onClick={() => setOffset(period.offset - 1)}>‹</button>
          <div className="an-period-range">{period.label}</div>
          <button className={`period-btn${period.isCurrent ? " an-nav-disabled" : ""}`} type="button" aria-label="Следующий период" disabled={period.isCurrent} onClick={() => setOffset(period.offset + 1)}>›</button>
          <button className={`wk-today-btn${period.isCurrent ? " wk-nav-current" : ""}`} type="button" onClick={() => setOffset(0)}>Текущий период</button>
        </div>
      </section>

      {(showHabitFilter || showCatFilter) && (
        <section className="panel an-filters-panel">
          {showHabitFilter && (
            <div className="an-filter-row"><label htmlFor="anHabit">Привычка</label>
              <select id="anHabit" className="tk-sort-select" value={habitFilter} onChange={(e) => setHabitFilter(e.target.value)}><option value="">Все привычки</option>{raw.habits.map((h) => <option key={h.habit_id} value={h.habit_id}>{h.emoji} {h.name}</option>)}</select></div>
          )}
          {showCatFilter && (
            <div className="an-filter-row"><label htmlFor="anCat">Категория расходов</label>
              <select id="anCat" className="tk-sort-select" value={catFilter} onChange={(e) => setCatFilter(e.target.value)}><option value="">Все категории</option>{expenseCats.map((c) => <option key={c.category_id} value={c.name}>{c.icon} {c.name}</option>)}</select></div>
          )}
          {(habitFilter || catFilter) && <button className="btn-secondary" type="button" onClick={() => { setHabitFilter(""); setCatFilter(""); }}>Сбросить фильтры</button>}
        </section>
      )}

      <section className="an-kpi-row">
        <div className={`an-kpi-card${habits ? "" : " an-kpi-unavailable"}`}>
          <div className="an-kpi-label">ПРИВЫЧКИ</div>
          <div className="an-kpi-value">{habits ? (habits.kpi.percent === null ? "—" : `${habits.kpi.percent}%`) : "—"}</div>
          <div className="an-kpi-sub">{habits ? (habits.kpi.percent === null ? "Нет данных за период" : `${habits.kpi.completedCount} из ${habits.kpi.possibleCount} выполнено`) : "Нет доступа к модулю «Привычки»"}</div>
          {habits && deltaView(data.deltas.habits)}
        </div>
        <div className={`an-kpi-card${tasks ? "" : " an-kpi-unavailable"}`}>
          <div className="an-kpi-label">ЗАДАЧИ</div>
          <div className="an-kpi-value">{tasks ? (tasks.kpi.percent === null ? "—" : `${tasks.kpi.percent}%`) : "—"}</div>
          <div className="an-kpi-sub">{tasks ? (tasks.kpi.totalDue === 0 ? "Нет задач за период" : `Всего ${tasks.kpi.totalDue} · выполнено ${tasks.kpi.completed} · осталось ${tasks.kpi.remaining}${tasks.kpi.overdueNow ? ` · просрочено ${tasks.kpi.overdueNow}` : ""}`) : "Нет доступа к модулю «Задачи»"}</div>
          {tasks && deltaView(data.deltas.tasks)}
        </div>
        <div className={`an-kpi-card${finance ? "" : " an-kpi-unavailable"}`}>
          <div className="an-kpi-label">ФИНАНСЫ</div>
          <div className="an-kpi-value">{finance ? signed(finance.kpi.balanceChange) : "—"}</div>
          <div className="an-kpi-sub">{finance ? `Доходы ${formatCurrency(finance.kpi.income)} · расходы ${formatCurrency(finance.kpi.expenses)}` : "Нет доступа к модулю «Финансы»"}</div>
        </div>
      </section>

      <section className="an-charts-row">
        <div className="panel an-chart-panel">
          <div className="panel-title">ВЫПОЛНЕНИЕ ПРИВЫЧЕК</div>
          {habits ? <div className="an-chart-wrap"><ChartCanvas build={(t) => lineConfig("Выполнение привычек", dailyLabels, habits.daily.map((d) => d.percent), "#8D6AE6", "rgba(141,106,230,.12)", 0.3, (v) => (v === null ? "Нет данных" : `${v}%`), t)} /></div>
            : <div className="empty-state"><div>Нет доступа к привычкам</div></div>}
        </div>
        <div className="panel an-chart-panel">
          <div className="panel-title">ЗАДАЧИ ПО ДНЯМ</div>
          {tasks ? <div className="an-chart-wrap"><ChartCanvas build={(t) => barsConfig(dailyLabels, [["Выполнено", "#59C7A6", tasks.daily.map((d) => d.completed)], ["Создано", "#8D6AE6", tasks.daily.map((d) => d.created)]], false, t)} /></div>
            : <div className="empty-state"><div>Нет доступа к задачам</div></div>}
        </div>
      </section>

      <section className="an-charts-row">
        <div className="panel an-chart-panel">
          <div className="panel-title">ОБЩИЙ ПРОГРЕСС</div>
          {anyProgress ? <div className="an-chart-wrap"><ChartCanvas build={(t) => lineConfig("Общий прогресс", dailyLabels, data.cumulative.map((d) => d.percent), "#D95687", "rgba(217,86,135,.12)", 0.25, (v) => (v === null ? "Нет данных" : `Накопительно: ${v}%`), t)} /></div>
            : <div className="empty-state"><div>Нет данных для расчёта прогресса</div></div>}
        </div>
        <div className="panel an-chart-panel">
          <div className="panel-title">ФИНАНСЫ</div>
          {finance ? <div className="an-chart-wrap"><ChartCanvas build={(t) => barsConfig(finance.series.map((d) => formatDateShort(d.date)), [["Доходы", "#59C7A6", finance.series.map((d) => d.income)], ["Расходы", "#D95687", finance.series.map((d) => d.expense)]], true, t)} /></div>
            : <div className="empty-state"><div>Нет доступа к финансам</div></div>}
        </div>
      </section>

      <section className="an-blocks-row">
        <div className="panel an-block-panel">
          <div className="panel-title">ЛУЧШИЕ ДНИ</div>
          {data.best.length === 0 ? <div className="empty-state"><div>Недостаточно данных</div></div> : (
            <div className="an-best-days-list">
              {data.best.slice(0, 5).map((d) => <div key={d.date} className="an-best-day-row"><span className="an-best-day-date">{formatDateFull(d.date)}</span><span className="an-best-day-pct">{d.progress}%</span></div>)}
              {data.best.length > 5 && <div className="an-best-day-more">и ещё {data.best.length - 5} дн. с таким же результатом</div>}
            </div>
          )}
        </div>
        <div className="panel an-block-panel">
          <div className="panel-title">РЕГУЛЯРНОСТЬ ПРИВЫЧЕК</div>
          {!habits || habits.perHabit.length === 0 ? <div className="empty-state"><div>{access.habits ? "Нет активных привычек" : "Нет доступа к привычкам"}</div></div> : (
            <div className="an-regularity-block">
              <div className="an-regularity-label">Самые регулярные</div>
              {habits.mostRegular.map((h) => <RegRow key={h.id} h={h} />)}
              {habits.leastRegular.length > 0 && <div className="an-regularity-label" style={{ marginTop: 14 }}>Реже всего</div>}
              {habits.leastRegular.map((h) => <RegRow key={h.id} h={h} />)}
            </div>
          )}
        </div>
      </section>

      <section className="an-blocks-row">
        <div className="panel an-block-panel">
          <div className="panel-title">ЗАДАЧИ</div>
          {!tasks ? <div className="empty-state"><div>Нет доступа к задачам</div></div> : (
            <div className="an-tasks-summary">
              {([["Выполнено (за период)", tasks.kpi.completedInPeriod], ["Из запланированных на период выполнено", `${tasks.kpi.completed} из ${tasks.kpi.totalDue}`], ["Осталось незавершённых", tasks.kpi.remaining], ["Просрочено сейчас", tasks.kpi.overdueNow]] as Array<[string, string | number]>).map(([l, v]) => (
                <div className="an-summary-row" key={l}><span className="an-summary-label">{l}</span><span className="an-summary-value">{v}</span></div>
              ))}
            </div>
          )}
        </div>
        <div className="panel an-block-panel">
          <div className="panel-title">ФИНАНСОВАЯ СВОДКА</div>
          {!finance || donut.length === 0 ? <div className="empty-state"><div>{finance ? "Нет расходов за период" : "Нет доступа к финансам"}</div></div> : (
            <div className="an-finance-summary">
              <div className="fn-donut-row">
                <div className="fn-donut-col">
                  <div className="donut-wrap fn-donut-wrap">
                    <ChartCanvas build={() => donutConfig(donut)} />
                    <DonutCenter percent={donut[0]?.percentage ?? null} caption={donut[0]?.name} />
                  </div>
                  <DonutTotal label="Расходы за период" value={formatCurrency(finance.kpi.expenses)} />
                </div>
                <div className="fn-legend">
                  {donut.map((c) => (
                    <div className="fn-legend-row" key={c.name}>
                      <span className="fn-legend-dot" style={{ background: c.color }} /><span className="fn-legend-name">{c.name}</span>
                      <span className="fn-legend-bar-track"><span className="fn-legend-bar-fill" style={{ width: `${maxDonut > 0 ? Math.max(4, Math.round((c.amount / maxDonut) * 100)) : 0}%`, background: c.color }} /></span>
                      <span className="fn-legend-pct">{c.percentage}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function RegRow({ h }: { h: { id: string; emoji: string; name: string; percent: number | null } }) {
  const p = h.percent ?? 0;
  return (
    <div className="top-habit-row">
      <div className="top-habit-name">{h.emoji} {h.name}</div>
      <div className="top-habit-bar-track"><div className="top-habit-bar-fill" style={{ width: `${Math.max(0, Math.min(100, p))}%`, background: "linear-gradient(90deg, var(--violet), var(--pink))" }} /></div>
      <div className="top-habit-pct">{p}%</div>
    </div>
  );
}

// ---- original Chart.js configurations (AnalyticsScripts.html) ----

const scales = (theme: Theme, yExtra: Record<string, unknown> = {}) => {
  const n = chartNeutrals(theme);
  return {
    x: { grid: { display: false }, ticks: { color: n.tick, maxRotation: 0, autoSkip: true, maxTicksLimit: 12 } },
    y: { beginAtZero: true, ticks: { color: n.tick }, grid: { color: n.grid }, ...yExtra },
  };
};

function lineConfig(label: string, labels: string[], data: Array<number | null>, color: string, fill: string, tension: number, tip: (v: number | null) => string, theme: Theme): ChartConfiguration {
  const n = chartNeutrals(theme);
  return {
    type: "line",
    data: { labels, datasets: [{ label, data, borderColor: color, backgroundColor: fill, fill: true, pointRadius: 0, borderWidth: 2, tension, spanGaps: false }] },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: scales(theme, { max: 100, ticks: { color: n.tick, callback: (v: string | number) => `${v}%` } }) as never,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => tip(c.parsed.y) } } },
      animation: { duration: 300 },
    },
  };
}

function barsConfig(labels: string[], series: Array<[string, string, number[]]>, currency: boolean, theme: Theme): ChartConfiguration {
  const n = chartNeutrals(theme);
  return {
    type: "bar",
    data: { labels, datasets: series.map(([label, color, data]) => ({ label, data, backgroundColor: color, borderRadius: 3, maxBarThickness: 16, categoryPercentage: 0.7, barPercentage: 0.9 })) },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: scales(theme, currency ? {} : { ticks: { color: n.tick, precision: 0 } }) as never,
      plugins: { legend: { display: true, position: "bottom", labels: { color: n.tick, boxWidth: 10, font: { size: 11 } } }, ...(currency ? { tooltip: { callbacks: { label: (c: { dataset: { label?: string }; parsed: { y: number | null } }) => `${c.dataset.label}: ${formatCurrency(c.parsed.y ?? 0)}` } } } : {}) },
      animation: { duration: 300 },
    },
  };
}

function donutConfig(display: Array<{ name: string; amount: number; color: string }>): ChartConfiguration {
  return {
    type: "doughnut",
    data: { labels: display.map((c) => c.name), datasets: [{ data: display.map((c) => c.amount), backgroundColor: display.map((c) => c.color), borderWidth: 0, spacing: 3, borderRadius: 4, hoverOffset: 8 }] },
    options: { cutout: "68%", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.label}: ${formatCurrency(c.parsed as number)}` } } }, animation: { duration: 300 } } as ChartConfiguration["options"],
  };
}
