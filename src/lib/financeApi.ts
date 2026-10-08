// Data access of the FINANCE module. Straight to the database with the user's own session: row-level security decides
// everything (own rows only, and only with a valid FINANCE entitlement). No user id is ever sent.
import { db, fail, ModuleError, pageAll } from "./tasksApi";
import { ACCOUNTS, DEFAULT_EXPENSE_CATEGORIES, DEFAULT_INCOME_CATEGORIES, PAYMENT_METHODS, shiftMonth, type Budget, type Category, type Tx, type TxType } from "./financeStats";

const TX_COLUMNS = "transaction_id,tx_date,type,amount,category,subcategory,description,account,payment_method,recurring,notes,created_at";
const num = (v: unknown) => Number(v) || 0;

export async function loadCategories(): Promise<Category[]> {
  const { data, error } = await db().from("finance_categories").select("category_id,name,type,icon,color,active,sort_order").order("sort_order", { ascending: true }).limit(400);
  if (error) fail(error);
  return ((data ?? []) as Category[]).filter((c) => c.active);
}

/** The first time a person opens Finance the ready-made categories of the original module are created (one batch: all or nothing). */
export async function seedDefaultCategories(): Promise<void> {
  const rows = [
    ...DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c, type: "expense" })),
    ...DEFAULT_INCOME_CATEGORIES.map((c) => ({ ...c, type: "income" })),
  ].map((c, i) => ({ ...c, sort_order: i + 1 }));
  const { error } = await db().from("finance_categories").insert(rows);
  // 23505: another tab seeded them first (the unique name index refused the second batch as a whole) - that is fine
  if (error && error.code !== "23505") fail(error);
}

/** transactions of a date range (the screen asks for the 6 months that end with the shown month: totals, charts and the trend) */
export async function loadTransactions(fromMonth: string, toMonth: string): Promise<Tx[]> {
  const [ty, tm] = toMonth.split("-").map(Number);
  return loadTransactionsBetween(`${fromMonth}-01`, `${toMonth}-${String(new Date(ty, tm, 0).getDate()).padStart(2, "0")}`);
}

/** transactions between two ISO dates (inclusive), newest first */
export async function loadTransactionsBetween(from: string, to: string): Promise<Tx[]> {
  const data = await pageAll<Tx>((a, b) => db().from("finance_transactions").select(TX_COLUMNS).gte("tx_date", from).lte("tx_date", to).order("tx_date", { ascending: false }).order("created_at", { ascending: false }).order("transaction_id").range(a, b));
  return data.map((t) => ({ ...t, amount: num(t.amount) }));
}
export const trendStart = (month: string) => shiftMonth(month, -5);

export async function loadBudgets(month: string): Promise<Budget[]> {
  const { data, error } = await db().from("finance_budgets").select("budget_id,month,category_id,amount").eq("month", month).limit(500);
  if (error) fail(error);
  return ((data ?? []) as Budget[]).map((b) => ({ ...b, amount: num(b.amount) }));
}

export interface TxInput {
  type: TxType;
  amount: number;
  category: string;
  subcategory: string;
  tx_date: string;
  description: string;
  account: string;
  payment_method: string;
  recurring: boolean;
  notes: string;
}

const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);

/** the same checks as FN_validateTransactionInput_ (the database re-checks everything) */
export function cleanTx(i: TxInput): TxInput {
  const amount = Math.round(Number(i.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw new ModuleError("other", "Сумма должна быть больше нуля.");
  const category = i.category.trim().slice(0, 60);
  if (!category) throw new ModuleError("other", "Выберите категорию.");
  if (!isDate(i.tx_date)) throw new ModuleError("other", "Укажите дату.");
  return {
    type: i.type === "income" ? "income" : "expense", amount, category,
    subcategory: i.subcategory.trim().slice(0, 80), tx_date: i.tx_date, description: i.description.trim().slice(0, 200),
    account: (ACCOUNTS as readonly string[]).includes(i.account) ? i.account : ACCOUNTS[0],
    payment_method: (PAYMENT_METHODS as readonly string[]).includes(i.payment_method) ? i.payment_method : PAYMENT_METHODS[0],
    recurring: !!i.recurring, notes: i.notes.trim().slice(0, 500),
  };
}

export async function addTransaction(input: TxInput): Promise<void> {
  const { error } = await db().from("finance_transactions").insert(cleanTx(input));
  if (error) fail(error, "Достигнут предел количества операций.");
}
export async function updateTransaction(id: string, input: TxInput): Promise<void> {
  const { error } = await db().from("finance_transactions").update(cleanTx(input)).eq("transaction_id", id);
  if (error) fail(error);
}
export async function deleteTransaction(id: string): Promise<void> {
  const { error } = await db().from("finance_transactions").delete().eq("transaction_id", id);
  if (error) fail(error);
}

/** set a budget: change the amount of the existing one, or create it (category null = the overall month budget) */
export async function saveBudget(month: string, categoryId: string | null, amount: number, existingId: string | null): Promise<void> {
  const a = Math.round(Number(amount) * 100) / 100;
  if (!Number.isFinite(a) || a < 0) throw new ModuleError("other", "Введите корректную сумму.");
  if (existingId) {
    const { error } = await db().from("finance_budgets").update({ amount: a }).eq("budget_id", existingId);
    if (error) fail(error);
    return;
  }
  const { error } = await db().from("finance_budgets").insert({ month, category_id: categoryId, amount: a });
  if (!error) return;
  if (error.code === "23505") {   // another tab created it meanwhile: change that one
    const found = (await loadBudgets(month)).find((b) => (b.category_id ?? null) === categoryId);
    if (found) { await saveBudget(month, categoryId, a, found.budget_id); return; }
  }
  fail(error);
}
