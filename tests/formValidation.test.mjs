// FINANCE form rules and the donut label (tester regressions): huge amounts, long values, 0 % / 100 %, bad input.
import { validateTxForm, validateBudgetAmount, percentLabel, formatAmount, formatCurrency, MAX_AMOUNT } from '../src/lib/financeStats.ts';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; if (!c) console.log('FAIL: ' + m); };
const v = (amount, date = '2026-10-13', category = 'Еда') => validateTxForm({ amount, date, category });
ok(Object.keys(v('1000')).length === 0, '1 000 is valid');
ok(Object.keys(v('999999')).length === 0, '999 999 is valid');
ok(Object.keys(v('2000000')).length === 0, '2 000 000 is valid');
ok(Object.keys(v('2000000000')).length === 0, '2 000 000 000 is valid');
ok(Object.keys(v('999999999999.99')).length === 0 && MAX_AMOUNT === 999999999999.99, 'the largest amount the database accepts is valid');
ok(v('1000000000000').amount === 'Слишком большая сумма (не больше 999 999 999 999 ₽).', 'one trillion is refused with an explanation');
ok(v('0').amount === 'Сумма должна быть больше нуля.' && v('-5').amount === 'Сумма должна быть больше нуля.', 'zero and negative amounts are refused');
ok(v('').amount === 'Введите сумму.', 'an empty amount is refused');
ok(v('12,5').amount === undefined && v('0.001').amount === 'Не больше двух знаков после запятой.', 'comma decimals ok, more than two decimals refused');
ok(v('abc').amount === 'Сумма должна быть больше нуля.', 'text is refused');
ok(v('10', '').date === 'Укажите дату.' && v('10', '1999-12-31').date !== undefined && v('10', '2101-01-01').date !== undefined, 'dates outside 2000..2100 / empty are refused');
ok(v('10', '2026-10-13', '').category === 'Выберите категорию.', 'category is required');
ok(validateBudgetAmount('0') === undefined && validateBudgetAmount('999999999999') === undefined, 'budget 0 and a huge budget are valid');
ok(validateBudgetAmount('-1') === 'Сумма не может быть отрицательной.' && validateBudgetAmount('') === 'Введите сумму.' && validateBudgetAmount('1000000000000') !== undefined, 'budget: negative / empty / too large are refused');
// the donut centre text always fits
ok(percentLabel(0) === '0%' && percentLabel(100) === '100%' && percentLabel(63) === '63%', '0 %, 63 %, 100 %');
ok(percentLabel(62.7) === '62,7%' && percentLabel(0.2) === '0,2%', 'one decimal with a comma');
ok(percentLabel(1000) === '999%+' && percentLabel(1e9) === '999%+', 'a budget exceeded by 10x or 1 000 000 x still fits: 999%+');
ok(percentLabel(NaN) === '—' && percentLabel(Infinity) === '—', 'not a number');
ok(percentLabel(63).length <= 5 && percentLabel(1e12).length <= 5, 'never longer than five characters');
// the exact total is printed with thousand separators, whatever the size
ok(formatCurrency(2000000000) === '₽ 2 000 000 000' && formatAmount(999999999999.99) === '999 999 999 999,99' && formatCurrency(1000) === '₽ 1 000', 'exact totals keep their grouping');
console.log(`FINANCE FORMS / DONUT: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
