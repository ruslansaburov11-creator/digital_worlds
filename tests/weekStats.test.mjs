// Differential test: "Неделя" built from the new TypeScript functions must equal the ORIGINAL WeekService.gs
// (week boundaries and label, habits / tasks aggregation, focus feed, daily rows, cumulative progress, summary), on random data
// including weeks that cross a month and a year boundary.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { computeWeekDays, weekLabel, habitsForWeek, tasksForWeek, buildDaily, buildCumulative, buildSummary } from '../src/lib/weekStats.ts';

const DIR = process.env.OLD_APP_DIR || '/Users/797RUS/Digital product/HabitTrackerApp';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };

let seed = 777;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const PRIORITIES = ['Критический', 'Высокий', 'Средний', 'Низкий', 'Очень низкий', 'Без приоритета'];
const STATUSES = ['Не начато', 'В работе', 'На проверке', 'Завершено'];
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

for (const [ty, tm, td] of [[2026, 10, 15], [2026, 10, 1], [2026, 10, 4], [2026, 12, 31], [2027, 1, 1], [2024, 2, 29], [2026, 3, 29], [2026, 11, 1]]) {
  const NOW = new Date(ty, tm - 1, td, 12, 0);
  class FixedDate extends Date { constructor(...a) { a.length ? super(...a) : super(NOW.getTime()); } }
  const ctx = vm.createContext({ Date: FixedDate });
  for (const f of ['Code.gs', 'TasksService.gs', 'WeekService.gs']) vm.runInContext(readFileSync(`${DIR}/${f}`, 'utf8'), ctx);
  ctx.WK_todayParts_ = () => ({ y: ty, m: tm, d: td, iso: iso(NOW) });
  ctx.APP_getCurrentUser_ = () => ({ userId: 'u' });
  ctx.APP_requireModuleAccess_ = () => {};

  for (const offset of [-2, -1, 0, 1, 2, 5]) {
    const oldDays = ctx.WK_computeWeekDays_(offset);
    const days = computeWeekDays(offset, NOW);
    ok(oldDays.length === 7 && days.length === 7 && oldDays.every((d, i) => d.iso === days[i].iso && d.label === days[i].label && d.d === days[i].d && d.m === days[i].m && d.y === days[i].y), `${ty}-${tm}-${td} offset ${offset}: the 7 days equal the original`);
    ok(days[0].label === 'ПН' && days[6].label === 'ВС', 'the week runs Monday..Sunday');
    ok(ctx.WK_buildWeekLabel_(oldDays) === weekLabel(days), `${ty}-${tm}-${td} offset ${offset}: week label equals the original`);

    for (let round = 0; round < 12; round++) {
      // habits: completions spread over the days of the shown week
      const hn = Math.floor(rnd() * 5);
      const oldHabits = [], newHabits = [], doneNew = {}, byMonthOld = {};
      for (let i = 0; i < hn; i++) {
        oldHabits.push({ id: 'h' + i, emoji: '💧', name: 'Привычка ' + i });
        newHabits.push({ habit_id: 'h' + i, emoji: '💧', name: 'Привычка ' + i });
        doneNew['h' + i] = new Set();
        for (const dd of days) if (rnd() < 0.5) {
          doneNew['h' + i].add(dd.iso);
          const key = dd.y + '-' + dd.m;
          (byMonthOld[key] ??= {});
          (byMonthOld[key]['h' + i] ??= {})[dd.d] = true;
        }
      }
      ctx.HT_readActiveHabits_ = () => oldHabits;
      ctx.HT_readCompletionsMap_ = (y, m) => byMonthOld[y + '-' + m] || {};
      // tasks around the week
      const tn = Math.floor(rnd() * 16);
      const oldTasks = [], newTasks = [];
      for (let i = 0; i < tn; i++) {
        const status = pick(STATUSES), completed = status === 'Завершено';
        const dd = rnd() < 0.15 ? '' : iso(new Date(days[0].y, days[0].m - 1, days[0].d + Math.floor(rnd() * 24) - 8));
        const priority = pick(PRIORITIES);
        oldTasks.push({ taskId: 't' + i, title: 'Задача ' + i, status, completed, priority, dueDate: dd });
        newTasks.push({ task_id: 't' + i, title: 'Задача ' + i, status, completed, priority, due_date: dd || null });
      }
      ctx.TK_readActiveTasks_ = () => oldTasks;

      for (const [ha, ta] of [[true, true], [true, false], [false, true], [false, false]]) {
        ctx.APP_hasAccess_ = (u, m) => (m === 'habits' ? ha : ta);
        const oldFull = JSON.parse(JSON.stringify(ctx.WK_getBootstrapData(offset)));
        const h = ha ? habitsForWeek(newHabits, doneNew, days) : null;
        const t = ta ? tasksForWeek(newTasks, days, iso(NOW)) : null;
        const daily = buildDaily(days, h, t);
        const cum = buildCumulative(daily);
        const sum = buildSummary(h, t, daily);
        const tag = `${ty}-${tm}-${td} off ${offset} r${round} access ${ha}/${ta}`;
        ok(JSON.stringify(oldFull.daily) === JSON.stringify(daily), `${tag}: daily rows equal the original`);
        ok(JSON.stringify(oldFull.cumulative) === JSON.stringify(cum), `${tag}: cumulative progress equals the original`);
        ok(JSON.stringify(oldFull.summary) === JSON.stringify(sum), `${tag}: summary equals the original`);
        if (ha) ok(JSON.stringify(oldFull.habits) === JSON.stringify(h), `${tag}: habits block equals the original`);
        if (ta) {
          ok(oldFull.tasks.total === t.total && oldFull.tasks.completed === t.completed, `${tag}: task counts equal the original`);
          ok(JSON.stringify(oldFull.tasks.byDay) === JSON.stringify(t.byDay), `${tag}: tasks by day equal the original`);
          ok(JSON.stringify(oldFull.tasks.overdue.map((x) => x.taskId)) === JSON.stringify(t.overdue.map((x) => x.taskId)), `${tag}: overdue list equals the original`);
          ok(JSON.stringify(oldFull.tasks.focus.map((x) => x.taskId)) === JSON.stringify(t.focus.map((x) => x.taskId)), `${tag}: focus feed equals the original`);
        }
      }
    }
  }
}

console.log(`${pass}/${pass + fail} checks passed`);
console.log(fail === 0 ? 'WEEK RULES EQUAL THE ORIGINAL' : 'WEEK RULES DIFFER FROM THE ORIGINAL');
process.exit(fail === 0 ? 0 : 1);
