import { useCallback, useEffect, useMemo, useState } from "react";
import { ModuleGate } from "../components/ModuleGate";
import { Donut, GroupedBars, LineChart } from "../components/charts";
import { callApi } from "../lib/api";
import { HabitsError, loadHabits, loadLogsBetween, type Habit } from "../lib/habitsApi";
import { loadTasks, ModuleError } from "../lib/tasksApi";
import { loadCategories } from "../lib/financeApi";
import { loadTransactionsBetween } from "../lib/financeApi";
import { donutDisplay, formatAmount, formatCurrency, type Category, type Tx } from "../lib/financeStats";
import type { Task } from "../lib/taskStats";
import { todayKey } from "../lib/taskStats";
import {
  buildBestDays, buildCumulativeProgress, buildDailyCombined, buildFinanceAgg, buildHabitsAgg, buildTasksAgg, delta, formatDateFull, formatDateShort, isoDaysInRange,
  PERIODS, previousComparablePeriod, resolvePeriod, type PeriodKey,
} from "../lib/analyticsStats";

interface ModuleRow { module_id: string; has_access: boolean }
interface Raw { habits: Habit[]; done: Record<string, Set<string>>; tasks: Task[]; tx: Tx[]; cats: Category[] }

export function AnalyticsPage() {
  return (
    <ModuleGate moduleId="ANALYTICS" route="/app/analytics" productSlug="analytics" title="Аналитика" wide>
      {() => <AnalyticsView />}
    </ModuleGate>
  );
}

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${formatCurrency(Math.abs(n))}`;

function AnalyticsView() {
  const [periodKey, setPeriodKey] = useState<PeriodKey>("30d");
  const [offset, setOffset] = useState(0);
  const [habitFilter, setHabitFilter] = useState("");
  const [catFilter, setCatFilter] = useState("");
  const [access, setAccess] = useState({ habits: false, tasks: false, finance: false });
  const [raw, setRaw] = useState<Raw | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const todayIso = todayKey();

  const period = useMemo(() => resolvePeriod(periodKey, offset, todayIso), [periodKey, offset, todayIso]);
  const cmp = useMemo(() => previousComparablePeriod(period), [period]);

  const load = useCallback(async () => {
    try {
      const r = await callApi<{ modules: ModuleRow[] }>("user-api", "GET", "/modules");
      const has = (id: string) => !!r.modules.find((m) => m.module_id === id)?.has_access;
      const acc = { habits: has("HABITS"), tasks: has("TASKS"), finance: has("FINANCE") };
      setAccess(acc);
      const [habits, done, tasks, tx, cats] = await Promise.all([
        acc.habits ? loadHabits() : Promise.resolve([] as Habit[]),
        acc.habits ? loadLogsBetween(cmp.startIso, period.endIso) : Promise.resolve({} as Record<string, Set<string>>),
        acc.tasks ? loadTasks() : Promise.resolve([] as Task[]),
        acc.finance ? loadTransactionsBetween(period.startIso, period.endIso) : Promise.resolve([] as Tx[]),
        acc.finance ? loadCategories() : Promise.resolve([] as Category[]),
      ]);
      setRaw({ habits: habits.filter((h) => h.active), done, tasks, tx, cats });
      setError(null);
    } catch (e) {
      if (!((e instanceof ModuleError || e instanceof HabitsError) && e.kind === "no_access")) setError(e instanceof Error ? e.message : "Не удалось загрузить аналитику.");
    } finally { setLoaded(true); }
  }, [period.startIso, period.endIso, cmp.startIso]);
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

  const expenseCats = (raw?.cats ?? []).filter((c) => c.type === "expense");

  if (!loaded) return <p className="app-muted">Загружаем…</p>;
  if (error || !data || !raw) {
    return (
      <section className="app-card auth-card">
        <h1>Аналитика</h1>
        <p className="app-error" role="alert">Не удалось загрузить аналитику.</p>
        <button className="btn btn-primary" onClick={() => { setLoaded(false); void load(); }}>Повторить</button>
      </section>
    );
  }
  const { habits, tasks, finance } = data;
  const dailyHabits = habits ? habits.daily : [];
  const dailyLabels = isoDaysInRange(period.startIso, period.endIso).map(formatDateShort);
  const deltaText = (d: number | null) => (d === null ? "Недостаточно данных для сравнения" : `${d > 0 ? "▲" : d < 0 ? "▼" : "•"} ${d > 0 ? "+" : ""}${d}% к прошлому периоду`);
  const deltaClass = (d: number | null) => (d === null || d === 0 ? "" : d > 0 ? "up" : "down");
  const donut = finance ? donutDisplay(finance.byCategory) : [];
  const maxDonut = donut.reduce((m, c) => Math.max(m, c.amount), 0);

  return (
    <>
      <section className="app-card td-head">
        <div>
          <h1>Аналитика</h1>
          <p className="app-muted">Твой прогресс и динамика в одном месте</p>
        </div>
      </section>

      <section className="app-card an-period">
        <div className="an-tabs">
          {PERIODS.map((p) => <button key={p.key} className={`tk-filter ${periodKey === p.key ? "on" : ""}`} onClick={() => { setPeriodKey(p.key); setOffset(0); }}>{p.label}</button>)}
        </div>
        <div className="wk-nav">
          <button className="app-icon-btn" aria-label="Предыдущий период" onClick={() => setOffset(period.offset - 1)}>‹</button>
          <span className="an-range">{period.label}</span>
          <button className="app-icon-btn" aria-label="Следующий период" disabled={period.isCurrent} onClick={() => setOffset(period.offset + 1)}>›</button>
          <button className="btn" onClick={() => setOffset(0)}>Текущий период</button>
        </div>
      </section>

      {((access.habits && raw.habits.length > 0) || (access.finance && expenseCats.length > 0)) && (
        <section className="app-card an-filters">
          {access.habits && raw.habits.length > 0 && (
            <label>Привычка<select value={habitFilter} onChange={(e) => setHabitFilter(e.target.value)}><option value="">Все привычки</option>{raw.habits.map((h) => <option key={h.habit_id} value={h.habit_id}>{h.emoji} {h.name}</option>)}</select></label>
          )}
          {access.finance && expenseCats.length > 0 && (
            <label>Категория расходов<select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}><option value="">Все категории</option>{expenseCats.map((c) => <option key={c.category_id} value={c.name}>{c.icon} {c.name}</option>)}</select></label>
          )}
          {(habitFilter || catFilter) && <button className="btn" onClick={() => { setHabitFilter(""); setCatFilter(""); }}>Сбросить фильтры</button>}
        </section>
      )}

      <div className="kpi-row an-kpis">
        <div className={`app-card kpi ${habits ? "" : "an-off"}`}>
          <span>Привычки</span><b>{habits ? (habits.kpi.percent === null ? "—" : `${habits.kpi.percent}%`) : "—"}</b>
          <small className="app-muted">{habits ? (habits.kpi.percent === null ? "Нет данных за период" : `${habits.kpi.completedCount} из ${habits.kpi.possibleCount} выполнено`) : "Нет доступа к модулю «Привычки»"}</small>
          {habits && <small className={`an-delta ${deltaClass(data.deltas.habits)}`}>{deltaText(data.deltas.habits)}</small>}
        </div>
        <div className={`app-card kpi ${tasks ? "" : "an-off"}`}>
          <span>Задачи</span><b>{tasks ? (tasks.kpi.percent === null ? "—" : `${tasks.kpi.percent}%`) : "—"}</b>
          <small className="app-muted">{tasks ? (tasks.kpi.totalDue === 0 ? "Нет задач за период" : `Всего ${tasks.kpi.totalDue} · выполнено ${tasks.kpi.completed} · осталось ${tasks.kpi.remaining}${tasks.kpi.overdueNow ? ` · просрочено ${tasks.kpi.overdueNow}` : ""}`) : "Нет доступа к модулю «Задачи»"}</small>
          {tasks && <small className={`an-delta ${deltaClass(data.deltas.tasks)}`}>{deltaText(data.deltas.tasks)}</small>}
        </div>
        <div className={`app-card kpi ${finance ? "" : "an-off"}`}>
          <span>Финансы</span><b>{finance ? signed(finance.kpi.balanceChange) : "—"}</b>
          <small className="app-muted">{finance ? `Доходы ${formatCurrency(finance.kpi.income)} · расходы ${formatCurrency(finance.kpi.expenses)}` : "Нет доступа к модулю «Финансы»"}</small>
        </div>
      </div>

      <div className="wk-charts">
        <section className="app-card">
          <h2 className="wk-h">Выполнение привычек</h2>
          {!habits ? <p className="app-muted td-empty">Нет доступа к привычкам</p> : <LineChart labels={dailyLabels} data={dailyHabits.map((d) => d.percent)} color="#8D6AE6" />}
        </section>
        <section className="app-card">
          <h2 className="wk-h">Задачи по дням</h2>
          {!tasks ? <p className="app-muted td-empty">Нет доступа к задачам</p> : <GroupedBars labels={dailyLabels} series={[
            { name: "Выполнено", color: "#59C7A6", data: tasks.daily.map((d) => d.completed) },
            { name: "Создано", color: "#8D6AE6", data: tasks.daily.map((d) => d.created) },
          ]} />}
        </section>
      </div>
      <div className="wk-charts">
        <section className="app-card">
          <h2 className="wk-h">Общий прогресс</h2>
          {!habits && !tasks ? <p className="app-muted td-empty">Нет данных для расчёта прогресса</p> : <LineChart labels={dailyLabels} data={data.cumulative.map((d) => d.percent)} color="#D95687" />}
        </section>
        <section className="app-card">
          <h2 className="wk-h">Финансы</h2>
          {!finance ? <p className="app-muted td-empty">Нет доступа к финансам</p> : <GroupedBars labels={finance.series.map((d) => formatDateShort(d.date))} format={formatCurrency} series={[
            { name: "Доходы", color: "#59C7A6", data: finance.series.map((d) => d.income) },
            { name: "Расходы", color: "#D95687", data: finance.series.map((d) => d.expense) },
          ]} />}
        </section>
      </div>

      <div className="wk-charts">
        <section className="app-card">
          <h2 className="wk-h">Лучшие дни</h2>
          {data.best.length === 0 ? <p className="app-muted td-empty">Недостаточно данных</p> : (
            <div className="an-best">
              {data.best.slice(0, 5).map((d) => <div key={d.date} className="an-best-row"><span>{formatDateFull(d.date)}</span><b>{d.progress}%</b></div>)}
              {data.best.length > 5 && <p className="app-muted">и ещё {data.best.length - 5} дн. с таким же результатом</p>}
            </div>
          )}
        </section>
        <section className="app-card">
          <h2 className="wk-h">Регулярность привычек</h2>
          {!habits || habits.perHabit.length === 0 ? <p className="app-muted td-empty">{access.habits ? "Нет активных привычек" : "Нет доступа к привычкам"}</p> : (
            <div>
              <div className="an-reg-label">Самые регулярные</div>
              {habits.mostRegular.map((h) => <div key={h.id} className="an-reg"><span>{h.emoji} {h.name}</span><span className="td-track"><span className="td-fill" style={{ width: `${h.percent}%` }} /></span><b>{h.percent}%</b></div>)}
              {habits.leastRegular.length > 0 && <div className="an-reg-label">Реже всего</div>}
              {habits.leastRegular.map((h) => <div key={h.id} className="an-reg"><span>{h.emoji} {h.name}</span><span className="td-track"><span className="td-fill" style={{ width: `${h.percent}%` }} /></span><b>{h.percent}%</b></div>)}
            </div>
          )}
        </section>
      </div>

      <div className="wk-charts">
        <section className="app-card">
          <h2 className="wk-h">Задачи</h2>
          {!tasks ? <p className="app-muted td-empty">Нет доступа к задачам</p> : (
            <div className="an-summary">
              <div><span>Выполнено (за период)</span><b>{tasks.kpi.completedInPeriod}</b></div>
              <div><span>Из запланированных на период выполнено</span><b>{tasks.kpi.completed} из {tasks.kpi.totalDue}</b></div>
              <div><span>Осталось незавершённых</span><b>{tasks.kpi.remaining}</b></div>
              <div><span>Просрочено сейчас</span><b>{tasks.kpi.overdueNow}</b></div>
            </div>
          )}
        </section>
        <section className="app-card">
          <h2 className="wk-h">Финансовая сводка</h2>
          {!finance ? <p className="app-muted td-empty">Нет доступа к финансам</p> : donut.length === 0 ? <p className="app-muted td-empty">Нет расходов за период</p> : (
            <div className="tk-donut">
              <Donut size={150} center={formatAmount(finance.kpi.expenses)} slices={donut.map((c) => ({ label: c.name, value: c.amount, color: c.color }))} />
              <ul className="fin-legend">
                {donut.map((c) => <li key={c.name}><i style={{ background: c.color }} /><span>{c.name}</span><span className="fin-legend-track"><span style={{ width: `${maxDonut > 0 ? Math.max(4, Math.round((c.amount / maxDonut) * 100)) : 0}%`, background: c.color }} /></span><b>{c.percentage}%</b></li>)}
              </ul>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
