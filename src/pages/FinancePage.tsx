import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ModuleGate } from "../components/ModuleGate";
import { Donut, GroupedBars } from "../components/charts";
import { ModuleError } from "../lib/tasksApi";
import {
  addTransaction, deleteTransaction, loadBudgets, loadCategories, loadTransactions, saveBudget, seedDefaultCategories, trendStart, updateTransaction, type TxInput,
} from "../lib/financeApi";
import {
  ACCOUNTS, applyFilters, budgetsView, dailyFlow, donutDisplay, expensesByCategory, FILTERS, formatAmount, formatCurrency, formatSigned, matchesPreset, monthIdOf,
  monthLabel, monthlyTrend, PAYMENT_METHODS, shiftMonth, sortMonth, summary, type Budget, type BudgetView, type Category, type Preset, type SortKey, type Tx, type TxType,
} from "../lib/financeStats";

export function FinancePage() {
  return (
    <ModuleGate moduleId="FINANCE" route="/app/finance" productSlug="finance-tracker" title="Финансы" wide>
      {({ denied }) => <FinanceView denied={denied} />}
    </ModuleGate>
  );
}

const INCOME_COLOR = "#59C7A6";
const EXPENSE_COLOR = "#D95687";

function FinanceView({ denied }: { denied: () => void }) {
  const [month, setMonth] = useState(() => monthIdOf(new Date()));
  const [categories, setCategories] = useState<Category[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<Preset>("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [editing, setEditing] = useState<Tx | "new" | null>(null);
  const [removing, setRemoving] = useState<Tx | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [budgetEdit, setBudgetEdit] = useState<{ categoryId: string | null; title: string; budgetId: string | null; amount: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = useCallback((e: unknown) => {
    if (e instanceof ModuleError && e.kind === "no_access") { denied(); return; }
    setError(e instanceof Error ? e.message : "Не получилось сохранить.");
  }, [denied]);

  const load = useCallback(async (m: string) => {
    try {
      let cats = await loadCategories();
      if (cats.length === 0) { await seedDefaultCategories(); cats = await loadCategories(); }
      const [t, b] = await Promise.all([loadTransactions(trendStart(m), m), loadBudgets(m)]);
      setCategories(cats); setTxs(t); setBudgets(b); setError(null);
    } catch (e) { fail(e); } finally { setLoaded(true); }
  }, [fail]);
  useEffect(() => { void load(month); }, [load, month]);

  const monthTx = useMemo(() => sortMonth(txs.filter((t) => t.tx_date.substring(0, 7) === month)), [txs, month]);
  const byCat = useMemo(() => expensesByCategory(monthTx, categories), [monthTx, categories]);
  const donut = useMemo(() => donutDisplay(byCat), [byCat]);
  const daily = useMemo(() => dailyFlow(monthTx, month), [monthTx, month]);
  const trend = useMemo(() => monthlyTrend(txs, month), [txs, month]);
  const views = useMemo(() => budgetsView(budgets, categories, monthTx), [budgets, categories, monthTx]);
  const sum = useMemo(() => summary(monthTx, views), [monthTx, views]);
  const visible = useMemo(() => applyFilters(monthTx, { preset, category: categoryFilter, search, sort }), [monthTx, preset, categoryFilter, search, sort]);
  const overall = views.find((b) => b.isOverall);
  const expenseCategories = categories.filter((c) => c.type === "expense");
  const byCatBudget: Record<string, BudgetView> = {};
  for (const v of views) if (!v.isOverall) byCatBudget[v.categoryId] = v;
  const maxDonut = donut.reduce((m, c) => Math.max(m, c.amount), 0);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try { await action(); await load(month); setEditing(null); setRemoving(null); setBudgetEdit(null); } catch (e) { fail(e); } finally { setBusy(false); }
  }

  return (
    <>
      <section className="app-card fn-head">
        <div>
          <h1>Финансы</h1>
          <p className="app-muted fn-month">{monthLabel(month)}</p>
        </div>
        <div className="fn-actions">
          <div className="wk-nav">
            <button className="app-icon-btn" aria-label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
            <button className="btn" onClick={() => setMonth(monthIdOf(new Date()))}>Текущий месяц</button>
            <button className="app-icon-btn" aria-label="Следующий месяц" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
          </div>
          <button className="btn btn-primary" onClick={() => setEditing("new")}>+ Новая операция</button>
        </div>
      </section>

      {error && <p className="app-error" role="alert" onClick={() => setError(null)}>{error}</p>}

      <div className="kpi-row fn-kpis">
        <div className="app-card kpi"><span>Доходы</span><b className="fn-in">{formatCurrency(sum.income)}</b></div>
        <div className="app-card kpi"><span>Расходы</span><b className="fn-out">{formatCurrency(sum.expenses)}</b></div>
        <div className="app-card kpi kpi-main"><span>Остаток бюджета</span><b className={sum.budget > 0 && sum.budgetRemaining < 0 ? "tk-bad" : ""}>{sum.budget > 0 ? formatCurrency(sum.budgetRemaining) : "—"}</b></div>
      </div>

      <section className="app-card fn-block">
        <h2 className="wk-h">Бюджет месяца</h2>
        {!overall || overall.amount <= 0 ? (
          <div className="fn-empty"><p className="app-muted">Общий бюджет ещё не задан</p><button className="btn" onClick={() => setBudgetEdit({ categoryId: null, title: "Общий бюджет", budgetId: overall?.budgetId ?? null, amount: overall?.amount ?? 0 })}>Задать бюджет</button></div>
        ) : (
          <>
            <div className="fn-budget-row">
              <span><b>{formatCurrency(sum.expenses)}</b> из <b>{formatCurrency(sum.budget)}</b></span>
              <button className="app-link" onClick={() => setBudgetEdit({ categoryId: null, title: "Общий бюджет", budgetId: overall.budgetId, amount: overall.amount })}>Изменить</button>
            </div>
            <div className="td-track fn-track-lg"><div className={`td-fill ${sum.expenses > sum.budget ? "over" : ""}`} style={{ width: `${Math.max(0, Math.min(100, sum.budgetProgress))}%` }} /></div>
            <p className={`fn-status ${sum.expenses > sum.budget ? "over" : ""}`}>{sum.expenses > sum.budget ? `Бюджет превышен на ${formatCurrency(sum.expenses - sum.budget)}` : `Осталось ${formatCurrency(sum.budgetRemaining)} (${sum.budgetProgress}%)`}</p>
          </>
        )}
      </section>

      <div className="wk-charts">
        <section className="app-card">
          <h2 className="wk-h">Расходы по категориям</h2>
          {byCat.length === 0 ? <p className="app-muted td-empty">Расходов в этом месяце пока нет</p> : (
            <div className="tk-donut">
              <Donut size={150} center={formatAmount(sum.expenses)} slices={donut.map((c) => ({ label: c.name, value: c.amount, color: c.color }))} />
              <ul className="fin-legend">
                {donut.map((c) => (
                  <li key={c.name}><i style={{ background: c.color }} /><span>{c.name}</span><span className="fin-legend-track"><span style={{ width: `${maxDonut > 0 ? Math.max(4, Math.round((c.amount / maxDonut) * 100)) : 0}%`, background: c.color }} /></span><b>{c.percentage}%</b></li>
                ))}
              </ul>
            </div>
          )}
        </section>
        <section className="app-card">
          <h2 className="wk-h">Доходы и расходы по дням</h2>
          <GroupedBars labels={daily.map((d) => String(d.day))} format={formatCurrency} series={[
            { name: "Доходы", color: INCOME_COLOR, data: daily.map((d) => d.income) },
            { name: "Расходы", color: EXPENSE_COLOR, data: daily.map((d) => d.expense) },
          ]} />
        </section>
      </div>

      <section className="app-card fn-block">
        <h2 className="wk-h">Динамика за 6 месяцев</h2>
        <GroupedBars labels={trend.map((d) => d.label)} format={formatCurrency} height={190} series={[
          { name: "Доходы", color: INCOME_COLOR, data: trend.map((d) => d.income) },
          { name: "Расходы", color: EXPENSE_COLOR, data: trend.map((d) => d.expense) },
        ]} />
      </section>

      <section className="app-card fn-block">
        <h2 className="wk-h">Бюджеты по категориям</h2>
        {expenseCategories.length === 0 ? <p className="app-muted td-empty">Бюджеты по категориям пока не заданы</p> : (
          <div className="fn-cat-budgets">
            {expenseCategories.map((c) => {
              const b = byCatBudget[c.category_id];
              return b ? (
                <div key={c.category_id} className="fn-cb">
                  <div className="fn-cb-head"><span>{b.icon} {b.categoryName}</span><span className={b.exceeded ? "tk-bad" : "app-muted"}>{formatCurrency(b.spent)} / {formatCurrency(b.amount)}</span></div>
                  <div className="td-track"><div className={`td-fill ${b.exceeded ? "over" : ""}`} style={{ width: `${Math.max(0, Math.min(100, b.percent))}%`, background: b.exceeded ? undefined : b.color }} /></div>
                  <div className="fn-cb-foot"><span className="app-muted">{b.percent}%</span><button className="app-link" onClick={() => setBudgetEdit({ categoryId: c.category_id, title: c.name, budgetId: b.budgetId, amount: b.amount })}>Изменить</button></div>
                </div>
              ) : (
                <div key={c.category_id} className="fn-cb unset">
                  <div className="fn-cb-head"><span>{c.icon} {c.name}</span><span className="app-muted">Бюджет не задан</span></div>
                  <button className="app-link" onClick={() => setBudgetEdit({ categoryId: c.category_id, title: c.name, budgetId: null, amount: 0 })}>+ Задать бюджет</button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="app-card tk-toolbar">
        <input className="tk-search" type="search" placeholder="Поиск по описанию и категории…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Поиск" />
        <select className="tk-select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Категория">
          <option value="">Все категории</option>
          {categories.map((c) => <option key={c.category_id} value={c.name}>{c.icon} {c.name}</option>)}
        </select>
        <select className="tk-select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Сортировка">
          <option value="newest">Сначала новые</option>
          <option value="oldest">Сначала старые</option>
          <option value="expenseDesc">Сначала крупные расходы</option>
          <option value="incomeDesc">Сначала крупные доходы</option>
        </select>
      </section>

      <section className="app-card tk-list-card">
        <div className="fn-list-head">
          <h2>Последние операции</h2>
          <div className="fn-chips">
            {FILTERS.map((f) => <button key={f.key} className={`tk-filter ${preset === f.key ? "on" : ""}`} onClick={() => setPreset(f.key)}><span>{f.label}</span><b>{monthTx.filter((t) => matchesPreset(t, f.key)).length}</b></button>)}
          </div>
        </div>
        {!loaded ? <p className="app-muted">Загружаем…</p> : monthTx.length === 0 ? (
          <div className="tk-empty"><div className="tk-empty-emoji">💰</div><b>За этот месяц операций пока нет.</b><button className="btn btn-primary" onClick={() => setEditing("new")}>+ Новая операция</button></div>
        ) : visible.length === 0 ? <p className="app-muted tk-none">Ничего не найдено</p> : (
          <ul className="tk-list">
            {visible.map((t) => {
              const cat = categories.find((c) => c.name === t.category);
              return (
                <li key={t.transaction_id} className="fn-tx">
                  <span className="fn-tx-date">{t.tx_date.slice(8, 10)}.{t.tx_date.slice(5, 7)}</span>
                  <button className="tk-title" onClick={() => setEditing(t)} title="Изменить"><span>{t.description || t.category}</span>{t.subcategory && <small>{t.subcategory}</small>}</button>
                  <span className="fn-chip" style={{ background: `${cat ? cat.color : "#8A8098"}29`, color: cat ? cat.color : "#8A8098" }}>{cat ? `${cat.icon} ` : ""}{t.category}</span>
                  <span className="tk-small fn-account">{t.account || "—"}</span>
                  <b className={t.type === "income" ? "fn-in" : "fn-out"}>{formatSigned(t.amount, t.type)}</b>
                  <div className="tk-menu-wrap">
                    <button className="app-icon-btn" onClick={() => setMenuFor(menuFor === t.transaction_id ? null : t.transaction_id)} aria-label="Действия">⋯</button>
                    {menuFor === t.transaction_id && (
                      <div className="tk-menu">
                        <button onClick={() => { setMenuFor(null); setEditing(t); }}>Редактировать</button>
                        <button className="danger" onClick={() => { setMenuFor(null); setRemoving(t); }}>Удалить</button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {editing && (
        <TxForm tx={editing === "new" ? null : editing} categories={categories} busy={busy} defaultDate={month === monthIdOf(new Date()) ? `${month}-${String(new Date().getDate()).padStart(2, "0")}` : `${month}-01`} onCancel={() => setEditing(null)}
          onSave={(input) => run(() => (editing === "new" ? addTransaction(input) : updateTransaction(editing.transaction_id, input)))} />
      )}
      {removing && (
        <div className="modal-back" onClick={() => setRemoving(null)}>
          <div className="app-card modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>Удалить операцию?</h2>
            <p className="app-muted">Операция «{removing.description || removing.category}» будет удалена. Это действие нельзя отменить.</p>
            <div className="habits-actions">
              <button className="btn btn-primary" disabled={busy} onClick={() => run(() => deleteTransaction(removing.transaction_id))}>Удалить</button>
              <button className="btn" onClick={() => setRemoving(null)}>Отмена</button>
            </div>
          </div>
        </div>
      )}
      {budgetEdit && <BudgetForm edit={budgetEdit} busy={busy} onCancel={() => setBudgetEdit(null)} onSave={(amount) => run(() => saveBudget(month, budgetEdit.categoryId, amount, budgetEdit.budgetId))} />}
    </>
  );
}

function BudgetForm({ edit, busy, onSave, onCancel }: { edit: { title: string; amount: number }; busy: boolean; onSave(a: number): void; onCancel(): void }) {
  const [value, setValue] = useState(edit.amount ? String(edit.amount) : "");
  function submit(e: FormEvent) { e.preventDefault(); onSave(Number(value)); }
  return (
    <div className="modal-back" onClick={onCancel}>
      <form className="app-card modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>Бюджет: {edit.title}</h2>
        <label>Сумма на месяц, ₽<input type="number" min={0} step="0.01" value={value} onChange={(e) => setValue(e.target.value)} autoFocus required /></label>
        <div className="habits-actions">
          <button className="btn btn-primary" disabled={busy || value === ""}>Сохранить</button>
          <button type="button" className="btn" onClick={onCancel}>Отмена</button>
        </div>
      </form>
    </div>
  );
}

function TxForm({ tx, categories, busy, defaultDate, onSave, onCancel }: { tx: Tx | null; categories: Category[]; busy: boolean; defaultDate: string; onSave(i: TxInput): void; onCancel(): void }) {
  const [type, setType] = useState<TxType>(tx?.type ?? "expense");
  const [amount, setAmount] = useState(tx ? String(tx.amount) : "");
  const [category, setCategory] = useState(tx?.category ?? "");
  const [subcategory, setSubcategory] = useState(tx?.subcategory ?? "");
  const [date, setDate] = useState(tx?.tx_date ?? defaultDate);
  const [description, setDescription] = useState(tx?.description ?? "");
  const [account, setAccount] = useState(tx?.account ?? ACCOUNTS[0]);
  const [method, setMethod] = useState(tx?.payment_method ?? PAYMENT_METHODS[0]);
  const [recurring, setRecurring] = useState(tx?.recurring ?? false);
  const [notes, setNotes] = useState(tx?.notes ?? "");
  const options = categories.filter((c) => c.type === type);
  // the picker always shows a category of the chosen type; an old category that was hidden since is kept while editing
  const names = options.map((c) => c.name);
  const current = names.includes(category) ? category : tx && tx.type === type && tx.category ? tx.category : names[0] ?? "";
  const list = current && !names.includes(current) ? [current, ...names] : names;
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({ type, amount: Number(amount), category: current, subcategory, tx_date: date, description, account, payment_method: method, recurring, notes });
  }
  return (
    <div className="modal-back" onClick={onCancel}>
      <form className="app-card modal tk-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{tx ? "Редактировать операцию" : "Новая операция"}</h2>
        <div className="tk-importance" role="group" aria-label="Тип операции">
          <button type="button" className={`tk-filter ${type === "income" ? "on" : ""}`} onClick={() => setType("income")}>Доход</button>
          <button type="button" className={`tk-filter ${type === "expense" ? "on" : ""}`} onClick={() => setType("expense")}>Расход</button>
        </div>
        <div className="tk-grid2">
          <label>Сумма, ₽<input type="number" min={0.01} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus /></label>
          <label>Дата<input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
          <label>Категория<select value={current} onChange={(e) => setCategory(e.target.value)}>{list.map((n) => { const c = categories.find((x) => x.name === n && x.type === type); return <option key={n} value={n}>{c ? `${c.icon} ` : ""}{n}</option>; })}</select></label>
          <label>Подкатегория<input value={subcategory} onChange={(e) => setSubcategory(e.target.value)} maxLength={80} /></label>
          <label>Счёт<select value={account} onChange={(e) => setAccount(e.target.value)}>{ACCOUNTS.map((a) => <option key={a}>{a}</option>)}</select></label>
          <label>Способ оплаты<select value={method} onChange={(e) => setMethod(e.target.value)}>{PAYMENT_METHODS.map((a) => <option key={a}>{a}</option>)}</select></label>
        </div>
        <label>Описание<input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} /></label>
        <label className="auth-check"><input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} />Регулярная операция</label>
        <label>Заметки<textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} /></label>
        <div className="habits-actions">
          <button className="btn btn-primary" disabled={busy || !amount || !current}>Сохранить</button>
          <button type="button" className="btn" onClick={onCancel}>Отмена</button>
        </div>
      </form>
    </div>
  );
}
