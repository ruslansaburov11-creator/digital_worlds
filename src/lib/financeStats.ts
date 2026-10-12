// Finance rules ported from FinanceService.gs / FinanceScripts.html (the Google Sheets app). Pure functions, no I/O.
// tests/financeStats.test.mjs runs the ORIGINAL .gs functions and these on the same data and compares the results.

export type TxType = "income" | "expense";

export interface Tx {
  transaction_id: string;
  tx_date: string;
  type: TxType;
  amount: number;
  category: string;
  subcategory: string;
  description: string;
  account: string;
  payment_method: string;
  recurring: boolean;
  notes: string;
  created_at: string;
}
export interface Category { category_id: string; name: string; type: TxType; icon: string; color: string; active: boolean; sort_order: number }
export interface Budget { budget_id: string; month: string; category_id: string | null; amount: number }

export const ACCOUNTS = ["Основной счёт", "Наличные", "Сбережения"] as const;
export const PAYMENT_METHODS = ["Карта", "Наличные", "Перевод", "Другое"] as const;
export const MONTH_NOMINATIVE = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];

export const DEFAULT_EXPENSE_CATEGORIES = [
  { name: "Жильё", icon: "🏠", color: "#3987e5" }, { name: "Продукты", icon: "🛒", color: "#d95926" },
  { name: "Рестораны", icon: "🍽️", color: "#199e70" }, { name: "Транспорт", icon: "🚗", color: "#c98500" },
  { name: "Здоровье", icon: "💊", color: "#d55181" }, { name: "Спорт", icon: "🏋️", color: "#008300" },
  { name: "Покупки", icon: "🛍️", color: "#9085e9" }, { name: "Развлечения", icon: "🎬", color: "#e66767" },
  { name: "Подписки", icon: "🔁", color: "#3987e5" }, { name: "Образование", icon: "📚", color: "#d95926" },
  { name: "Путешествия", icon: "✈️", color: "#199e70" }, { name: "Связь", icon: "📱", color: "#c98500" },
  { name: "Дом", icon: "🧹", color: "#d55181" }, { name: "Подарки", icon: "🎁", color: "#008300" },
  { name: "Другое", icon: "•", color: "#796F89" },
];
export const DEFAULT_INCOME_CATEGORIES = [
  { name: "Зарплата", icon: "💼", color: "#3987e5" }, { name: "Бизнес", icon: "📈", color: "#d95926" },
  { name: "Инвестиции", icon: "💹", color: "#199e70" }, { name: "Фриланс", icon: "💻", color: "#c98500" },
  { name: "Подарки", icon: "🎁", color: "#d55181" }, { name: "Другое", icon: "•", color: "#796F89" },
];

const pad = (n: number) => String(n).padStart(2, "0");
export const monthIdOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const monthLabel = (id: string) => `${MONTH_NOMINATIVE[parseInt(id.split("-")[1], 10) - 1]} ${id.split("-")[0]}`;

export function shiftMonth(id: string, delta: number): string {
  const [ys, ms] = id.split("-");
  let y = parseInt(ys, 10), m = parseInt(ms, 10) - 1 + delta;
  y += Math.floor(m / 12);
  m = ((m % 12) + 12) % 12;
  return `${y}-${pad(m + 1)}`;
}

export const sumByType = (txs: Array<{ type: string; amount: number }>, type: TxType) => txs.reduce((s, t) => (t.type === type ? s + t.amount : s), 0);

export interface CategoryTotal { categoryId: string; name: string; amount: number; percentage: number; color: string; icon: string }

export function expensesByCategory(monthTx: Tx[], categories: Category[]): CategoryTotal[] {
  const byCat: Record<string, number> = {};
  for (const t of monthTx) if (t.type === "expense") byCat[t.category] = (byCat[t.category] || 0) + t.amount;
  const total = Object.keys(byCat).reduce((s, k) => s + byCat[k], 0);
  const meta: Record<string, Category> = {};
  for (const c of categories) meta[c.name] = c;
  return Object.keys(byCat).map((name) => {
    const m = meta[name];
    return { categoryId: m ? m.category_id : "", name, amount: byCat[name], percentage: total > 0 ? Math.round((byCat[name] / total) * 1000) / 10 : 0, color: m ? m.color : "#8A8098", icon: m ? m.icon : "•" };
  }).sort((a, b) => b.amount - a.amount);
}

export function dailyFlow(monthTx: Tx[], monthId: string): Array<{ date: string; day: number; income: number; expense: number }> {
  const [y, m] = monthId.split("-").map((x) => parseInt(x, 10));
  const dim = new Date(y, m, 0).getDate();
  const byDay: Record<number, { income: number; expense: number }> = {};
  for (let d = 1; d <= dim; d++) byDay[d] = { income: 0, expense: 0 };
  for (const t of monthTx) {
    const day = parseInt(t.tx_date.substring(8, 10), 10);
    if (!day || !byDay[day]) continue;
    byDay[day][t.type] += t.amount;
  }
  const out = [];
  for (let d = 1; d <= dim; d++) out.push({ date: `${monthId}-${pad(d)}`, day: d, income: byDay[d].income, expense: byDay[d].expense });
  return out;
}

/** income / expense of the 6 months ending with monthId (inclusive) */
export function monthlyTrend(allTx: Tx[], monthId: string): Array<{ month: string; label: string; income: number; expense: number }> {
  const [y, m] = monthId.split("-").map((x) => parseInt(x, 10));
  const ids: string[] = [];
  for (let i = 5; i >= 0; i--) {
    let mm = m - i, yy = y;
    while (mm <= 0) { mm += 12; yy -= 1; }
    ids.push(`${yy}-${pad(mm)}`);
  }
  const byMonth: Record<string, { income: number; expense: number }> = {};
  for (const id of ids) byMonth[id] = { income: 0, expense: 0 };
  for (const t of allTx) {
    const mid = t.tx_date ? t.tx_date.substring(0, 7) : "";
    if (byMonth[mid]) byMonth[mid][t.type] += t.amount;
  }
  return ids.map((id) => ({ month: id, label: MONTH_NOMINATIVE[parseInt(id.split("-")[1], 10) - 1].substring(0, 3), income: byMonth[id].income, expense: byMonth[id].expense }));
}

export interface BudgetView {
  budgetId: string; categoryId: string; categoryName: string; icon: string; color: string; isOverall: boolean;
  amount: number; spent: number; remaining: number; percent: number; exceeded: boolean;
}

/** every budget row of the month annotated with actual spend (category_id null = the overall month budget) */
export function budgetsView(monthBudgets: Budget[], categories: Category[], monthTx: Tx[]): BudgetView[] {
  const spentByCat: Record<string, number> = {};
  for (const t of monthTx) if (t.type === "expense") spentByCat[t.category] = (spentByCat[t.category] || 0) + t.amount;
  const totalExpenses = sumByType(monthTx, "expense");
  const byId: Record<string, Category> = {};
  for (const c of categories) byId[c.category_id] = c;
  return monthBudgets.map((b) => {
    const isOverall = !b.category_id;
    const cat = isOverall ? null : byId[b.category_id as string];
    const spent = isOverall ? totalExpenses : cat ? spentByCat[cat.name] || 0 : 0;
    return {
      budgetId: b.budget_id, categoryId: b.category_id ?? "",
      categoryName: isOverall ? "Общий бюджет" : cat ? cat.name : "—",
      icon: isOverall ? "💰" : cat ? cat.icon : "•",
      color: isOverall ? "#8D6AE6" : cat ? cat.color : "#8A8098",
      isOverall, amount: b.amount, spent, remaining: b.amount - spent,
      percent: b.amount > 0 ? Math.round((spent / b.amount) * 1000) / 10 : 0,
      exceeded: spent > b.amount,
    };
  });
}

/** the KPI numbers of the header: month income / expenses / overall budget, what is left and how much of it is used */
export function summary(monthTx: Tx[], views: BudgetView[]) {
  const income = sumByType(monthTx, "income");
  const expenses = sumByType(monthTx, "expense");
  const overall = views.find((b) => b.isOverall);
  const budget = overall ? overall.amount : 0;
  return { income, expenses, budget, budgetRemaining: budget - expenses, budgetProgress: budget > 0 ? Math.round((expenses / budget) * 1000) / 10 : 0 };
}

/** donut + legend: the 5 biggest categories and one "Остальное" bucket for everything past that */
export function donutDisplay(byCat: CategoryTotal[]): CategoryTotal[] {
  const TOP_N = 5;
  if (byCat.length <= TOP_N + 1) return byCat;
  const top = byCat.slice(0, TOP_N);
  const rest = byCat.slice(TOP_N);
  top.push({
    categoryId: "", name: "Остальное", amount: rest.reduce((s, c) => s + c.amount, 0),
    percentage: Math.round(rest.reduce((s, c) => s + c.percentage, 0) * 10) / 10, color: "#796F89", icon: "•",
  });
  return top;
}

export type Preset = "all" | "income" | "expense";
export type SortKey = "newest" | "oldest" | "expenseDesc" | "incomeDesc";
export const FILTERS: Array<{ key: Preset; label: string }> = [{ key: "all", label: "Все" }, { key: "income", label: "Доходы" }, { key: "expense", label: "Расходы" }];

export function matchesPreset(t: Tx, preset: Preset): boolean {
  if (preset === "income") return t.type === "income";
  if (preset === "expense") return t.type === "expense";
  return true;
}

export function applyFilters(txs: Tx[], o: { preset: Preset; category: string; search: string; sort: SortKey }): Tx[] {
  const search = o.search.trim().toLowerCase();
  const out = txs.filter((t) => {
    if (!matchesPreset(t, o.preset)) return false;
    if (o.category && t.category !== o.category) return false;
    if (search && !`${t.description || ""} ${t.category || ""} ${t.subcategory || ""}`.toLowerCase().includes(search)) return false;
    return true;
  });
  out.sort((a, b) => {
    switch (o.sort) {
      case "oldest": return a.tx_date < b.tx_date ? -1 : a.tx_date > b.tx_date ? 1 : 0;
      case "expenseDesc": return (b.type === "expense" ? b.amount : 0) - (a.type === "expense" ? a.amount : 0);
      case "incomeDesc": return (b.type === "income" ? b.amount : 0) - (a.type === "income" ? a.amount : 0);
      default: return a.tx_date < b.tx_date ? 1 : a.tx_date > b.tx_date ? -1 : 0;
    }
  });
  return out;
}

/** the month's list as the old bootstrap sorted it: date descending, then newest created first */
export function sortMonth(monthTx: Tx[]): Tx[] {
  return monthTx.slice().sort((a, b) => (a.tx_date < b.tx_date ? 1 : a.tx_date > b.tx_date ? -1 : a.created_at < b.created_at ? 1 : -1));
}

/** "1 234,50" (whole amounts without kopecks), thousands separated by a space */
export function formatAmount(amount: number): string {
  const n = Number(amount) || 0;
  const isWhole = Math.round(n * 100) % 100 === 0;
  const fixed = isWhole ? n.toFixed(0) : n.toFixed(2);
  const parts = fixed.split(".");
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return parts.join(",");
}
export const formatCurrency = (amount: number) => `₽ ${formatAmount(amount)}`;
export const formatSigned = (amount: number, type: TxType) => `${type === "income" ? "+" : "−"}₽ ${formatAmount(Math.abs(amount))}`;

/** the rules of a transaction form (the database checks the same): errors are shown next to the field BEFORE anything is sent */
export const MAX_AMOUNT = 999_999_999_999.99;
export interface TxFormErrors { amount?: string; date?: string; category?: string }
export function validateTxForm(v: { amount: string; date: string; category: string }): TxFormErrors {
  const e: TxFormErrors = {};
  const n = Number(String(v.amount).replace(",", "."));
  if (v.amount.trim() === "") e.amount = "Введите сумму.";
  else if (!Number.isFinite(n) || n <= 0) e.amount = "Сумма должна быть больше нуля.";
  else if (n > MAX_AMOUNT) e.amount = "Слишком большая сумма (не больше 999 999 999 999 ₽).";
  else if (Math.round(n * 100) / 100 !== n) e.amount = "Не больше двух знаков после запятой.";
  if (!v.date) e.date = "Укажите дату.";
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || v.date < "2000-01-01" || v.date > "2100-12-31") e.date = "Дата должна быть между 2000 и 2100 годом.";
  if (!v.category) e.category = "Выберите категорию.";
  return e;
}
export function validateBudgetAmount(v: string): string | undefined {
  const n = Number(String(v).replace(",", "."));
  if (v.trim() === "") return "Введите сумму.";
  if (!Number.isFinite(n) || n < 0) return "Сумма не может быть отрицательной.";
  if (n >= 1_000_000_000_000) return "Слишком большая сумма (меньше 1 000 000 000 000 ₽).";
  return undefined;
}

/** the short text in the middle of a donut: always fits ("63%", "62,7%", "999%+") */
export function percentLabel(p: number): string {
  if (!Number.isFinite(p)) return "—";
  const r = Math.round(p * 10) / 10;
  if (r > 999) return "999%+";
  return `${String(r).replace(".", ",")}%`;
}
