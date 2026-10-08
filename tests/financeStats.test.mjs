// Differential test: the new TypeScript finance calculations must equal the ORIGINAL FinanceService.gs
// (expenses by category, daily flow, 6-month trend, budgets view, default categories) on random data, plus hand-checked
// examples of the client-side pieces of FinanceScripts.html (amount format, donut "Остальное" bucket, list filters / sorts).
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import {
  expensesByCategory, dailyFlow, monthlyTrend, budgetsView, summary, sumByType, shiftMonth, monthLabel, donutDisplay, applyFilters, formatAmount, formatSigned,
  DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES, ACCOUNTS, PAYMENT_METHODS,
} from '../src/lib/financeStats.ts';

const DIR = process.env.OLD_APP_DIR || '/Users/797RUS/Digital product/HabitTrackerApp';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };

const ctx = vm.createContext({});
vm.runInContext(readFileSync(`${DIR}/FinanceService.gs`, 'utf8'), ctx);

// the lists and default categories are the same as in the original
ok(JSON.stringify(ctx.FN_DEFAULT_EXPENSE_CATEGORIES) === JSON.stringify(DEFAULT_EXPENSE_CATEGORIES), 'default expense categories equal the original (names, icons, colours)');
ok(JSON.stringify(ctx.FN_DEFAULT_INCOME_CATEGORIES) === JSON.stringify(DEFAULT_INCOME_CATEGORIES), 'default income categories equal the original');
ok(JSON.stringify(ctx.FN_ACCOUNTS) === JSON.stringify(ACCOUNTS) && JSON.stringify(ctx.FN_PAYMENT_METHODS) === JSON.stringify(PAYMENT_METHODS), 'accounts and payment methods equal the original');

let seed = 31337;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const catsAll = [...DEFAULT_EXPENSE_CATEGORIES.map((c, i) => ({ ...c, type: 'expense', id: 'e' + i })), ...DEFAULT_INCOME_CATEGORIES.map((c, i) => ({ ...c, type: 'income', id: 'i' + i }))];

for (let round = 0; round < 250; round++) {
  const monthId = pick(['2026-10', '2026-02', '2024-02', '2026-01', '2026-12', '2027-03']);
  const [y, m] = monthId.split('-').map(Number);
  const dim = new Date(y, m, 0).getDate();
  const n = Math.floor(rnd() * 30);
  const oldTx = [], newTx = [];
  for (let i = 0; i < n; i++) {
    // dates in the month, the 5 months before and a stray one far away
    const off = Math.floor(rnd() * 8) - 6;
    const dt = new Date(y, m - 1 + off, 1 + Math.floor(rnd() * 28));
    const date = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    const type = rnd() < 0.3 ? 'income' : 'expense';
    const cat = pick(catsAll.filter((c) => c.type === type));
    const amount = Math.round(rnd() * 100000) / 100 + 0.01;
    oldTx.push({ transactionId: 't' + i, date, type, amount, category: rnd() < 0.1 ? 'Удалённая' : cat.name, subcategory: '', description: 'd' + i, account: 'Основной счёт', paymentMethod: 'Карта', recurring: false, notes: '', createdAt: '2026-10-01T00:00:' + String(i).padStart(2, '0') });
    newTx.push({ transaction_id: 't' + i, tx_date: date, type, amount, category: oldTx[i].category, subcategory: '', description: 'd' + i, account: 'Основной счёт', payment_method: 'Карта', recurring: false, notes: '', created_at: oldTx[i].createdAt });
  }
  const oldCats = catsAll.map((c, i) => ({ categoryId: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color, active: true, sortOrder: i }));
  const newCats = catsAll.map((c, i) => ({ category_id: c.id, name: c.name, type: c.type, icon: c.icon, color: c.color, active: true, sort_order: i }));
  const oldMonthTx = oldTx.filter((t) => t.date.substring(0, 7) === monthId);
  const newMonthTx = newTx.filter((t) => t.tx_date.substring(0, 7) === monthId);

  ok(JSON.stringify(ctx.FN_buildExpensesByCategory_(oldMonthTx, oldCats)) === JSON.stringify(expensesByCategory(newMonthTx, newCats).map((x) => x)), `round ${round}: expenses by category equal the original`);
  ok(JSON.stringify(ctx.FN_buildDailyFlow_(oldMonthTx, monthId)) === JSON.stringify(dailyFlow(newMonthTx, monthId)), `round ${round}: daily flow equals the original (${dim} days)`);
  ok(JSON.stringify(ctx.FN_buildMonthlyTrend_(oldTx, monthId)) === JSON.stringify(monthlyTrend(newTx, monthId)), `round ${round}: 6-month trend equals the original`);
  ok(ctx.FN_sumByType_(oldMonthTx, 'income') === sumByType(newMonthTx, 'income') && ctx.FN_sumByType_(oldMonthTx, 'expense') === sumByType(newMonthTx, 'expense'), `round ${round}: month totals equal the original`);

  // budgets: overall + some categories (some pointing at a category that no longer exists)
  const oldBud = [], newBud = [];
  if (rnd() < 0.8) { const a = Math.round(rnd() * 200000); oldBud.push({ budgetId: 'b0', month: monthId, categoryId: '', amount: a }); newBud.push({ budget_id: 'b0', month: monthId, category_id: null, amount: a }); }
  for (let i = 0; i < 5; i++) {
    if (rnd() < 0.6) { const c = pick(catsAll.filter((x) => x.type === 'expense')); const a = Math.round(rnd() * 50000); oldBud.push({ budgetId: 'b' + (i + 1), month: monthId, categoryId: rnd() < 0.1 ? 'gone' : c.id, amount: a }); newBud.push({ budget_id: 'b' + (i + 1), month: monthId, category_id: oldBud[oldBud.length - 1].categoryId, amount: a }); }
  }
  const oldView = ctx.FN_buildBudgetsView_(oldBud, oldCats, oldMonthTx);
  const newView = budgetsView(newBud, newCats, newMonthTx);
  ok(JSON.stringify(oldView) === JSON.stringify(newView), `round ${round}: budgets view equals the original`);
  const s = summary(newMonthTx, newView);
  const overall = oldView.filter((b) => b.isOverall)[0];
  const budgetAmount = overall ? overall.amount : 0;
  const exp = ctx.FN_sumByType_(oldMonthTx, 'expense');
  ok(s.budget === budgetAmount && s.budgetRemaining === budgetAmount - exp && s.budgetProgress === (budgetAmount > 0 ? Math.round((exp / budgetAmount) * 1000) / 10 : 0), `round ${round}: header KPIs equal the original formulas`);
}
ok(ctx.FN_monthLabel_('2026-10') === monthLabel('2026-10') && ctx.FN_monthLabel_('2027-01') === monthLabel('2027-01'), 'month labels equal the original');
ok(shiftMonth('2026-01', -1) === '2025-12' && shiftMonth('2026-12', 1) === '2027-01' && shiftMonth('2026-03', -14) === '2025-01' && shiftMonth('2026-10', 0) === '2026-10', 'month navigation crosses year edges');

// hand-checked: client side of FinanceScripts.html
ok(formatAmount(0) === '0' && formatAmount(1234) === '1 234' && formatAmount(1234567.5) === '1 234 567,50' && formatAmount(999.99) === '999,99' && formatAmount(1000) === '1 000' && formatAmount(12.3) === '12,30', 'amount format: spaces between thousands, comma, kopecks only when needed');
ok(formatSigned(500, 'income') === '+₽ 500' && formatSigned(1500.5, 'expense') === '−₽ 1 500,50', 'signed amounts: + for income, − for expense');
const ct = (name, amount, pct) => ({ categoryId: name, name, amount, percentage: pct, color: '#111111', icon: 'i' });
const six = [ct('a', 60, 40), ct('b', 30, 20), ct('c', 30, 20), ct('d', 15, 10), ct('e', 9, 6), ct('f', 6, 4)];
ok(donutDisplay(six).length === 6 && donutDisplay(six)[5].name === 'f', 'up to 6 categories are shown as they are');
const seven = [...six, ct('g', 3, 2)];
const d7 = donutDisplay(seven);
ok(d7.length === 6 && d7[5].name === 'Остальное' && d7[5].amount === 9 && d7[5].percentage === 6 && d7[5].color === '#796F89', 'with 7+ categories the 5 biggest are kept and the rest become "Остальное"');

const T = (id, o) => ({ transaction_id: id, tx_date: '2026-10-10', type: 'expense', amount: 100, category: 'Продукты', subcategory: '', description: id, account: 'Основной счёт', payment_method: 'Карта', recurring: false, notes: '', created_at: '2026-10-10T00:00:00Z', ...o });
const txs = [T('a', { tx_date: '2026-10-03', amount: 500 }), T('b', { tx_date: '2026-10-20', type: 'income', amount: 9000, category: 'Зарплата', description: 'Аванс' }), T('c', { tx_date: '2026-10-11', amount: 2500, category: 'Рестораны', subcategory: 'кофе' }), T('d', { tx_date: '2026-10-20', type: 'income', amount: 300, category: 'Фриланс' })];
const ids = (r) => r.map((t) => t.transaction_id).join();
const f = (o) => ids(applyFilters(txs, { preset: 'all', category: '', search: '', sort: 'newest', ...o }));
ok(f({}) === 'b,d,c,a', 'newest first');
ok(f({ sort: 'oldest' }) === 'a,c,b,d', 'oldest first');
ok(f({ sort: 'expenseDesc' }) === 'c,a,b,d', 'biggest expenses first (income counts as 0)');
ok(f({ sort: 'incomeDesc' }) === 'b,d,a,c', 'biggest income first (expenses count as 0)');
ok(f({ preset: 'income' }) === 'b,d' && f({ preset: 'expense' }) === 'c,a', 'presets Доходы / Расходы');
ok(f({ category: 'Рестораны' }) === 'c', 'category filter');
ok(f({ search: 'КОФЕ' }) === 'c' && f({ search: 'аванс' }) === 'b' && f({ search: 'фрил' }) === 'd', 'search looks in description, category and subcategory, ignoring case');
ok(f({ search: 'нет' }) === '', 'no match = empty');

console.log(`${pass}/${pass + fail} checks passed`);
console.log(fail === 0 ? 'FINANCE RULES EQUAL THE ORIGINAL' : 'FINANCE RULES DIFFER FROM THE ORIGINAL');
process.exit(fail === 0 ? 0 : 1);
