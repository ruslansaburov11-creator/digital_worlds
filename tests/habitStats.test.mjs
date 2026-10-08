// Differential test: the new TypeScript statistics must give exactly the numbers of the ORIGINAL Google Apps Script code
// (StatsService.gs), on random data, for past, current and future months.
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { computeStats } from '../src/lib/habitStats.ts';

const GS = process.env.STATS_GS || '/Users/797RUS/Digital product/HabitTrackerApp/StatsService.gs';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };

function legacy(now) {
  // the original code reads `new Date()`: give it a fixed "today"
  class FixedDate extends Date { constructor(...a) { a.length ? super(...a) : super(now.getTime()); } }
  const ctx = vm.createContext({ Date: FixedDate });
  vm.runInContext(readFileSync(GS, 'utf8'), ctx);
  return ctx.HT_computeStats_;
}

let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const today = new Date(2026, 9, 15);           // 15 Oct 2026
const run = legacy(today);

for (const [year, month] of [[2026, 9], [2026, 10], [2026, 11], [2026, 2], [2024, 2], [2025, 12], [2027, 1]]) {
  for (let round = 0; round < 25; round++) {
    const dim = new Date(year, month, 0).getDate();
    const habits = Array.from({ length: Math.floor(rnd() * 8) }, (_, i) => ({ id: 'h' + i, habit_id: 'h' + i, target: [0, 5, 12, 20, 31][Math.floor(rnd() * 5)] }));
    const legacyDone = {}, newDone = {};
    for (const h of habits) {
      legacyDone[h.id] = {}; newDone[h.id] = new Set();
      const p = rnd();
      for (let d = 1; d <= dim; d++) if (rnd() < p) { legacyDone[h.id][d] = true; newDone[h.id].add(d); }
    }
    const a = JSON.parse(JSON.stringify(run(habits, legacyDone, year, month)));
    const b = computeStats(habits, newDone, year, month, today);
    let same = a.daysInMonth === b.daysInMonth && a.asOfDay === b.asOfDay
      && a.kpi.done === b.kpi.done && a.kpi.remaining === b.kpi.remaining && a.kpi.days === b.kpi.days && a.kpi.progress === b.kpi.progress;
    for (const h of habits) {
      const x = a.habitStats[h.id], y = b.habits[h.habit_id];
      same = same && x.completedCount === y.completed && x.possible === y.possible && x.percent === y.percent && x.currentStreak === y.currentStreak && x.bestStreak === y.bestStreak;
    }
    for (let d = 0; d < 31; d++) {
      const x = a.daily[d], y = b.daily[d];
      same = same && x.day === y.day && x.count === y.count && x.percent === y.percent && x.inMonth === y.inMonth;
    }
    ok(same, `month ${year}-${month} round ${round}: new statistics equal the original`);
  }
}
// hand-checked example
const ex = computeStats([{ habit_id: 'a', target: 4 }], { a: new Set([1, 2, 3, 5]) }, 2026, 9, today);
ok(ex.habits.a.completed === 4 && ex.habits.a.percent === 100 && ex.habits.a.bestStreak === 3 && ex.habits.a.currentStreak === 0, 'hand-checked example');
console.log(`${pass}/${pass + fail} checks passed`);
console.log(fail === 0 ? 'HABIT STATISTICS EQUAL THE ORIGINAL' : 'HABIT STATISTICS DIFFER');
process.exit(fail === 0 ? 0 : 1);
