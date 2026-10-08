// Differential test: "Сегодня" built from the new TypeScript functions must equal the ORIGINAL TodayService.gs
// (TD_getHabitSummary_, TD_getTaskSummary_, TD_buildTodaySummary_, greeting/date label), run on the same random data.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { habitSummary, taskSummary, daySummary, dateInfo, greetingForHour } from '../src/lib/todayStats.ts';

const DIR = process.env.OLD_APP_DIR || '/Users/797RUS/Digital product/HabitTrackerApp';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };

const NOW = new Date(2026, 9, 15, 14, 30);                       // Thu 15 Oct 2026, 14:30
const parts = { y: 2026, m: 10, d: 15, iso: '2026-10-15', hour: 14 };
class FixedDate extends Date { constructor(...a) { a.length ? super(...a) : super(NOW.getTime()); } }

const ctx = vm.createContext({ Date: FixedDate });
for (const f of ['Code.gs', 'StatsService.gs', 'TasksService.gs', 'TodayService.gs']) vm.runInContext(readFileSync(`${DIR}/${f}`, 'utf8'), ctx);

let seed = 4242;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const PRIORITIES = ['Критический', 'Высокий', 'Средний', 'Низкий', 'Очень низкий', 'Без приоритета'];
const STATUSES = ['Не начато', 'В работе', 'На проверке', 'Завершено'];
const off = (n) => { const d = new Date(2026, 9, 15 + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

for (let round = 0; round < 250; round++) {
  // habits
  const hn = Math.floor(rnd() * 7);
  const oldHabits = [], newHabits = [], oldComp = {}, newComp = {};
  for (let i = 0; i < hn; i++) {
    const target = pick([0, 10, 20, 28]);
    oldHabits.push({ id: 'h' + i, emoji: pick(['💧', '🏃', '📚']), name: 'Привычка ' + i, target });
    newHabits.push({ habit_id: 'h' + i, emoji: oldHabits[i].emoji, name: 'Привычка ' + i, target });
    oldComp['h' + i] = {}; newComp['h' + i] = new Set();
    const p = rnd();
    for (let d = 1; d <= 15; d++) if (rnd() < p) { oldComp['h' + i][d] = true; newComp['h' + i].add(d); }
  }
  ctx.HT_readActiveHabits_ = () => oldHabits;
  ctx.HT_readCompletionsMap_ = () => oldComp;
  const a = JSON.parse(JSON.stringify(ctx.TD_getHabitSummary_(parts)));
  const b = habitSummary(newHabits, newComp, NOW);
  ok(a.total === b.total && a.completed === b.completed && a.progress === b.progress && a.bestStreak === b.bestStreak, `round ${round}: habit totals equal the original`);
  ok(a.items.every((x, i) => x.id === b.items[i].id && x.completedToday === b.items[i].completedToday && x.currentStreak === b.items[i].currentStreak && x.name === b.items[i].name), `round ${round}: habit rows equal the original`);

  // tasks
  const tn = Math.floor(rnd() * 16);
  const oldTasks = [], newTasks = [];
  for (let i = 0; i < tn; i++) {
    const status = pick(STATUSES), completed = status === 'Завершено';
    const due = rnd() < 0.2 ? '' : off(Math.floor(rnd() * 9) - 5);
    const priority = pick(PRIORITIES);
    oldTasks.push({ taskId: 't' + i, title: 'Задача ' + i, status, completed, priority, dueDate: due });
    newTasks.push({ task_id: 't' + i, title: 'Задача ' + i, status, completed, priority, due_date: due || null });
  }
  ctx.TK_readActiveTasks_ = () => oldTasks;
  const c = JSON.parse(JSON.stringify(ctx.TD_getTaskSummary_(parts)));
  const d = taskSummary(newTasks, parts.iso);
  ok(c.dueToday.total === d.dueToday.total && c.dueToday.completed === d.dueToday.completed && c.overdue.total === d.overdue.total, `round ${round}: task counts equal the original`);
  ok(JSON.stringify(c.dueToday.items.map((x) => x.taskId)) === JSON.stringify(d.dueToday.items.map((x) => x.taskId)), `round ${round}: due-today order equals the original`);
  ok(JSON.stringify(c.overdue.items.map((x) => x.taskId)) === JSON.stringify(d.overdue.items.map((x) => x.taskId)), `round ${round}: overdue list equals the original`);
  ok(JSON.stringify(c.focus.map((x) => x.taskId)) === JSON.stringify(d.focus.map((x) => x.taskId)), `round ${round}: the focus feed (5 tiers) equals the original`);
  ok(c.dueToday.items.every((x, i) => x.displayStatus === d.dueToday.items[i].displayStatus && x.daysLeft === d.dueToday.items[i].daysLeft), `round ${round}: derived fields equal the original`);

  // the day summary under every access combination
  for (const [ha, ta] of [[true, true], [true, false], [false, true], [false, false]]) {
    ctx.APP_getCurrentUser_ = () => ({ userId: 'u' });
    ctx.TD_todayParts_ = () => parts;
    const full = JSON.parse(JSON.stringify(ctx.TD_buildTodaySummary_({ habits: ha, tasks: ta })));
    const mine = daySummary(ha ? b : null, ta ? d : null);
    ok(JSON.stringify(full.summary) === JSON.stringify(mine), `round ${round} access ${ha}/${ta}: day summary equals the original`);
    ok(full.date.label === dateInfo(NOW).label && full.date.greeting === dateInfo(NOW).greeting && full.date.iso === dateInfo(NOW).iso, `round ${round}: date label / greeting equal the original`);
  }
}
for (const h of [0, 4, 5, 11, 12, 17, 18, 23]) ok(ctx.TD_greetingForHour_(h) === greetingForHour(h), `greeting for hour ${h}`);
// an empty day is not a finished day
ok(daySummary({ total: 0, completed: 0, progress: 0, bestStreak: 0, items: [] }, { dueToday: { total: 0, completed: 0, items: [] }, overdue: { total: 0, items: [] }, focus: [] }).dayComplete === false, 'an empty day is not "День закрыт"');

console.log(`${pass}/${pass + fail} checks passed`);
console.log(fail === 0 ? 'TODAY RULES EQUAL THE ORIGINAL' : 'TODAY RULES DIFFER FROM THE ORIGINAL');
process.exit(fail === 0 ? 0 : 1);
