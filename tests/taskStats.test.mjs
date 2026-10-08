// Differential test: the new TypeScript task rules must give exactly the results of the ORIGINAL Google Apps Script code
// (TasksService.gs: display status, days left, statistics) on random data, plus hand-checked examples of the list filters/sort.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { computeStats, displayStatus, daysLeft, daysBetween, applyFilters, matchesPreset, STATUSES, PRIORITIES, DISPLAY_STATUSES } from '../src/lib/taskStats.ts';

const DIR = process.env.OLD_APP_DIR || '/Users/797RUS/Digital product/HabitTrackerApp';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };

const ctx = vm.createContext({});
vm.runInContext(readFileSync(`${DIR}/Code.gs`, 'utf8'), ctx);
vm.runInContext(readFileSync(`${DIR}/TasksService.gs`, 'utf8'), ctx);

// the constants are the same lists
ok(JSON.stringify(ctx.TK_STATUSES) === JSON.stringify(STATUSES), 'statuses equal the original list');
ok(JSON.stringify(ctx.TK_PRIORITIES) === JSON.stringify(PRIORITIES), 'priorities equal the original list');
ok(JSON.stringify(ctx.TK_DISPLAY_STATUSES) === JSON.stringify(DISPLAY_STATUSES), 'display statuses equal the original list');

let seed = 987;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const today = '2026-10-15';
const dateOff = (n) => { const d = new Date(2026, 9, 15 + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

for (let round = 0; round < 300; round++) {
  const n = Math.floor(rnd() * 14);
  const old = [], neu = [];
  for (let i = 0; i < n; i++) {
    const status = pick(STATUSES), completed = status === 'Завершено';
    const due = rnd() < 0.2 ? '' : dateOff(Math.floor(rnd() * 30) - 15);
    old.push({ taskId: 't' + i, status, completed, priority: pick(PRIORITIES), dueDate: due });
    neu.push({ task_id: 't' + i, status, completed, priority: old[i].priority, due_date: due || null });
  }
  const a = JSON.parse(JSON.stringify(ctx.TK_computeStats_(old, today)));
  const b = computeStats(neu, today);
  ok(JSON.stringify(a.kpi) === JSON.stringify(b.kpi), `round ${round}: KPI equals the original`);
  ok(JSON.stringify(a.statusCounts) === JSON.stringify(b.statusCounts), `round ${round}: status counts equal the original`);
  ok(JSON.stringify(a.priorityCounts) === JSON.stringify(b.priorityCounts), `round ${round}: priority counts equal the original`);
  for (let i = 0; i < n; i++) {
    ok(ctx.TK_displayStatus_(old[i], today) === displayStatus(neu[i], today), `round ${round}: display status of task ${i}`);
    ok(ctx.TK_daysLeftForTask_(old[i], today) === daysLeft(neu[i], today), `round ${round}: days left of task ${i}`);
  }
}
for (const [x, y] of [['2026-10-15', '2026-10-15'], ['2026-10-16', '2026-10-15'], ['2026-10-01', '2026-10-15'], ['2026-03-29', '2026-03-28'], ['2026-11-01', '2026-10-31'], ['2027-01-01', '2026-12-31']]) {
  ok(ctx.TK_daysBetween_(x, y) === daysBetween(x, y), `daysBetween ${x} - ${y}`);
}
ok(daysBetween(null, today) === null && ctx.TK_daysBetween_('', today) === null, 'an empty date gives null in both');

// hand-checked: the list filters and sorts of TasksScripts.html
const T = (id, o) => ({ task_id: id, title: id, description: '', status: 'Не начато', priority: 'Средний', owner: '', start_date: null, due_date: null, kanban: 'Бэклог', importance: 'Важно', completed: false, completed_at: null, sort_order: 0, created_at: '2026-10-01T00:00:00Z', ...o });
const list = [
  T('late', { due_date: '2026-10-10', priority: 'Критический', created_at: '2026-10-02T00:00:00Z' }),
  T('today', { due_date: today, priority: 'Высокий', created_at: '2026-10-03T00:00:00Z' }),
  T('later', { due_date: '2026-10-30', priority: 'Низкий', created_at: '2026-10-04T00:00:00Z' }),
  T('nodate', { priority: 'Без приоритета', description: 'Купить молоко', created_at: '2026-10-05T00:00:00Z' }),
  T('done', { status: 'Завершено', completed: true, due_date: '2026-10-01', priority: 'Высокий', kanban: 'Готово', created_at: '2026-10-06T00:00:00Z' }),
];
const ids = (r) => r.map((t) => t.task_id).join();
const f = (preset, search = '', sort = 'dueDate') => ids(applyFilters(list, { preset, search, sort }, today));
ok(f('all') === 'done,late,today,later,nodate', 'sort by due date: earliest first, no date last');
ok(f('active') === 'late,today,later,nodate', 'preset active = not completed');
ok(f('today') === 'today', 'preset today = due today and not completed');
ok(f('overdue') === 'late', 'preset overdue = display status Просрочено (a completed late task is not overdue)');
ok(f('completed') === 'done', 'preset completed');
ok(f('highPriority', '', 'priority') === 'late,done,today' || f('highPriority', '', 'priority') === 'late,today,done', 'preset high priority = Критический or Высокий');
ok(f('all', '', 'priority') === 'late,today,done,later,nodate', 'sort by priority follows the old rank order');
ok(f('all', '', 'newest') === 'done,nodate,later,today,late', 'sort newest first');
ok(f('all', '', 'oldest') === 'late,today,later,nodate,done', 'sort oldest first');
ok(f('all', 'молоко') === 'nodate', 'search looks into the description');
ok(f('all', 'LATE') === 'late,later', 'search is case-insensitive');
ok(f('all', 'нет такого') === '', 'search with no match gives an empty list');
ok(matchesPreset(list[1], 'today', today) && !matchesPreset(list[4], 'today', today), 'a completed task is not "today"');

console.log(`${pass}/${pass + fail} checks passed`);
console.log(fail === 0 ? 'TASK RULES EQUAL THE ORIGINAL' : 'TASK RULES DIFFER FROM THE ORIGINAL');
process.exit(fail === 0 ? 0 : 1);
