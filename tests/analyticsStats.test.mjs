// Differential test: the new TypeScript analytics must equal the ORIGINAL AnalyticsService.gs on the same data:
// period resolution (7d / 30d / 90d / year, offsets, clamping), the comparison period, habits / tasks / finance aggregates,
// the combined daily / cumulative / best-days series, and the whole AN_getBootstrapData answer under every access combination.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import {
  resolvePeriod, previousComparablePeriod, isoDaysInRange, monthsInRange, delta, buildHabitsAgg, buildTasksAgg, buildFinanceAgg,
  buildDailyCombined, buildCumulativeProgress, buildBestDays, formatDateShort,
} from '../src/lib/analyticsStats.ts';
import { DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES } from '../src/lib/financeStats.ts';

const DIR = process.env.OLD_APP_DIR || '/Users/797RUS/Digital product/HabitTrackerApp';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };

let seed = 99;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const PRIORITIES = ['Критический', 'Высокий', 'Средний', 'Низкий', 'Очень низкий', 'Без приоритета'];
const STATUSES = ['Не начато', 'В работе', 'На проверке', 'Завершено'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const catsAll = [...DEFAULT_EXPENSE_CATEGORIES.map((c, i) => ({ ...c, type: 'expense', id: 'e' + i })), ...DEFAULT_INCOME_CATEGORIES.map((c, i) => ({ ...c, type: 'income', id: 'i' + i }))];

for (const [ty, tm, td] of [[2026, 10, 15], [2026, 1, 3], [2024, 3, 1], [2026, 12, 31]]) {
  const NOW = new Date(ty, tm - 1, td, 12, 0);
  const todayIso = iso(NOW);
  class FixedDate extends Date { constructor(...a) { a.length ? super(...a) : super(NOW.getTime()); } }
  // the original formats timestamps with Utilities.formatDate in the script timezone: emulate it with the machine's local time
  const Utilities = { formatDate: (dt, tz, fmt) => { const d = new Date(dt); const p = (n) => String(n).padStart(2, '0'); return fmt === 'yyyy-MM-dd' ? `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` : fmt; } };
  const ctx = vm.createContext({ Date: FixedDate, Session: { getScriptTimeZone: () => 'local' }, Utilities });
  for (const f of ['Code.gs', 'TasksService.gs', 'FinanceService.gs', 'AnalyticsService.gs']) vm.runInContext(readFileSync(`${DIR}/${f}`, 'utf8'), ctx);
  ctx.AN_todayParts_ = () => ({ y: ty, m: tm, d: td, iso: todayIso });
  ctx.APP_getCurrentUser_ = () => ({ userId: 'u' });
  ctx.APP_requireModuleAccess_ = () => {};

  // ---- periods
  for (const key of ['7d', '30d', '90d', 'year', 'bogus']) for (const off of [0, -1, -2, -5, 1, 3, -2000, -3000]) {
    const a = JSON.parse(JSON.stringify(ctx.AN_resolvePeriod_(key, off)));
    const b = resolvePeriod(key, off, todayIso);
    ok(JSON.stringify(a) === JSON.stringify(b), `${todayIso} period ${key} offset ${off}: equals the original`);
    const pa = JSON.parse(JSON.stringify(ctx.AN_previousComparablePeriod_(a)));
    ok(JSON.stringify(pa) === JSON.stringify(previousComparablePeriod(b)), `${todayIso} comparison of ${key} offset ${off}: equals the original`);
    ok(JSON.stringify(ctx.AN_isoDaysInRange_(a.startIso, a.endIso)) === JSON.stringify(isoDaysInRange(b.startIso, b.endIso)), `${todayIso} days of ${key} ${off}`);
    ok(JSON.stringify(ctx.AN_monthsInRange_(a.startIso, a.endIso)) === JSON.stringify(monthsInRange(b.startIso, b.endIso)), `${todayIso} months of ${key} ${off}`);
  }
  ok(ctx.AN_delta_(50, 40) === delta(50, 40) && ctx.AN_delta_(null, 40) === delta(null, 40) && ctx.AN_delta_(0, null) === delta(0, null) && ctx.AN_delta_(30, 60) === delta(30, 60), 'KPI delta equals the original (null stays null)');

  // ---- full answers
  for (let round = 0; round < 25; round++) {
    const key = pick(['7d', '30d', '90d', 'year']);
    const off = pick([0, 0, -1, -2]);
    const period = resolvePeriod(key, off, todayIso);
    const cmp = previousComparablePeriod(period);

    // habits (created at various days, completions on random days across the last ~14 months)
    const hn = Math.floor(rnd() * 7);
    const oldHabits = [], newHabits = [], doneNew = {}, byMonthOld = {};
    for (let i = 0; i < hn; i++) {
      const created = new Date(ty, tm - 1, td - Math.floor(rnd() * 500), 8, 0).toISOString();
      oldHabits.push({ id: 'h' + i, emoji: '💧', name: 'Привычка ' + i, createdAt: created });
      newHabits.push({ habit_id: 'h' + i, emoji: '💧', name: 'Привычка ' + i, created_at: created });
      doneNew['h' + i] = new Set();
      const p = rnd();
      for (let k = 0; k < 430; k++) if (rnd() < p) {
        const dt = new Date(ty, tm - 1, td - k);
        doneNew['h' + i].add(iso(dt));
        const mk = dt.getFullYear() + '-' + (dt.getMonth() + 1);
        ((byMonthOld[mk] ??= {})['h' + i] ??= {})[dt.getDate()] = true;
      }
    }
    ctx.HT_readActiveHabits_ = () => oldHabits;
    ctx.HT_readCompletionsMap_ = (y, m) => byMonthOld[y + '-' + m] || {};
    // tasks
    const tn = Math.floor(rnd() * 25);
    const oldTasks = [], newTasks = [];
    for (let i = 0; i < tn; i++) {
      const status = pick(STATUSES), completed = status === 'Завершено';
      const dd = rnd() < 0.15 ? '' : iso(new Date(ty, tm - 1, td + Math.floor(rnd() * 300) - 250));
      const createdAt = new Date(ty, tm - 1, td - Math.floor(rnd() * 300), 2, 30).toISOString();
      const completedAt = completed ? new Date(ty, tm - 1, td - Math.floor(rnd() * 200), 1, 30).toISOString() : '';
      const priority = pick(PRIORITIES);
      oldTasks.push({ taskId: 't' + i, title: 'T' + i, status, completed, priority, dueDate: dd, completedAt, createdAt });
      newTasks.push({ task_id: 't' + i, title: 'T' + i, status, completed, priority, due_date: dd || null, completed_at: completedAt || null, created_at: createdAt });
    }
    ctx.TK_readActiveTasks_ = () => oldTasks;
    // finance
    const fn = Math.floor(rnd() * 40);
    const oldTx = [], newTx = [];
    for (let i = 0; i < fn; i++) {
      const type = rnd() < 0.3 ? 'income' : 'expense';
      const cat = pick(catsAll.filter((c) => c.type === type));
      const date = iso(new Date(ty, tm - 1, td - Math.floor(rnd() * 400)));
      const amount = Math.round(rnd() * 90000) / 100 + 0.01;
      oldTx.push({ transactionId: 'x' + i, date, type, amount, category: cat.name, subcategory: '', description: '', account: 'a', paymentMethod: 'b', recurring: false, notes: '', createdAt: '', updatedAt: '' });
      newTx.push({ transaction_id: 'x' + i, tx_date: date, type, amount, category: cat.name, subcategory: '', description: '', account: 'a', payment_method: 'b', recurring: false, notes: '', created_at: '' });
    }
    ctx.FN_readAllTransactions_ = () => oldTx;
    ctx.FN_readActiveCategories_ = () => catsAll.map((c, i) => ({ categoryId: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color, active: true, sortOrder: i, createdAt: '' }));
    const newCats = catsAll.map((c, i) => ({ category_id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color, active: true, sort_order: i }));

    const filterHabit = hn && rnd() < 0.3 ? 'h0' : '';
    const filterCat = rnd() < 0.3 ? pick(catsAll.filter((c) => c.type === 'expense')).name : '';

    for (const [ha, ta, fa] of [[true, true, true], [true, false, true], [false, true, false], [false, false, false], [true, true, false]]) {
      ctx.APP_hasAccess_ = (u, m) => ({ habits: ha, tasks: ta, finance: fa })[m];
      const old = JSON.parse(JSON.stringify(ctx.AN_getBootstrapData(key, off, { habitId: filterHabit, financeCategory: filterCat })));
      const tag = `${todayIso} r${round} ${key}/${off} access ${ha}${ta}${fa}`;

      const hAgg = ha ? buildHabitsAgg(newHabits, doneNew, period.startIso, period.endIso, filterHabit) : null;
      const hPrev = ha ? buildHabitsAgg(newHabits, doneNew, cmp.startIso, cmp.endIso, filterHabit) : null;
      const tAgg = ta ? buildTasksAgg(newTasks, period.startIso, period.endIso, todayIso) : null;
      const tPrev = ta ? buildTasksAgg(newTasks, cmp.startIso, cmp.endIso, todayIso) : null;
      const fAgg = fa ? buildFinanceAgg(newTx, newCats, period.startIso, period.endIso, filterCat) : null;
      const days = isoDaysInRange(period.startIso, period.endIso);
      const combined = buildDailyCombined(days, hAgg ? hAgg.dailyMap : {}, tAgg ? tAgg.dueByDayMap : {});
      const cumulative = buildCumulativeProgress(combined);
      const best = buildBestDays(combined);

      ok(JSON.stringify(old.period) === JSON.stringify(period), `${tag}: period`);
      if (ha) {
        ok(JSON.stringify(old.habits.kpi) === JSON.stringify(hAgg.kpi) && old.habits.habitsCount === hAgg.habitsCount, `${tag}: habits KPI`);
        ok(JSON.stringify(old.habits.daily) === JSON.stringify(hAgg.daily), `${tag}: habits daily (days before a habit existed are not misses)`);
        ok(JSON.stringify(old.habits.perHabit) === JSON.stringify(hAgg.perHabit), `${tag}: per-habit regularity`);
        ok(JSON.stringify(old.habits.mostRegular) === JSON.stringify(hAgg.mostRegular) && JSON.stringify(old.habits.leastRegular) === JSON.stringify(hAgg.leastRegular), `${tag}: most / least regular lists`);
      }
      if (ta) {
        ok(JSON.stringify(old.tasks.kpi) === JSON.stringify(tAgg.kpi), `${tag}: tasks KPI`);
        ok(JSON.stringify(old.tasks.daily) === JSON.stringify(tAgg.daily), `${tag}: tasks created / completed per day (local calendar day)`);
      }
      if (fa) {
        ok(JSON.stringify(old.finance.kpi) === JSON.stringify(fAgg.kpi) && old.finance.seriesGranularity === fAgg.seriesGranularity, `${tag}: finance KPI and granularity`);
        ok(JSON.stringify(old.finance.series) === JSON.stringify(fAgg.series), `${tag}: finance series`);
        ok(JSON.stringify(old.finance.byCategory) === JSON.stringify(fAgg.byCategory), `${tag}: finance by category`);
      }
      ok(JSON.stringify(old.dailyCombined) === JSON.stringify(combined), `${tag}: combined daily`);
      ok(JSON.stringify(old.cumulativeProgress) === JSON.stringify(cumulative), `${tag}: cumulative progress`);
      ok(JSON.stringify(old.bestDays) === JSON.stringify(best), `${tag}: best days (all ties, no empty days)`);
      ok(old.deltas.habitsPercent === (ha ? delta(hAgg.kpi.percent, hPrev.kpi.percent) : null) && old.deltas.tasksPercent === (ta ? delta(tAgg.kpi.percent, tPrev.kpi.percent) : null), `${tag}: deltas to the previous period`);
    }
  }
}
ok(formatDateShort('2026-10-15') === '15.10' && formatDateShort('2026-10') === '10.26', 'short date labels (day and month series)');

console.log(`${pass}/${pass + fail} checks passed`);
console.log(fail === 0 ? 'ANALYTICS EQUAL THE ORIGINAL' : 'ANALYTICS DIFFER FROM THE ORIGINAL');
process.exit(fail === 0 ? 0 : 1);
