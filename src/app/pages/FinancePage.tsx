import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ChartConfiguration } from "chart.js";
import { ModuleError } from "../../lib/tasksApi";
import {
  addTransaction, deleteTransaction, loadBudgets, loadCategories, loadTransactions, saveBudget, seedDefaultCategories, trendStart, updateTransaction, type TxInput,
} from "../../lib/financeApi";
import {
  ACCOUNTS, applyFilters, budgetsView, dailyFlow, donutDisplay, expensesByCategory, FILTERS, formatCurrency, formatSigned, matchesPreset, monthIdOf,
  monthLabel, monthlyTrend, PAYMENT_METHODS, shiftMonth, sortMonth, summary, validateBudgetAmount, validateTxForm, type Budget, type BudgetView, type Category, type Preset, type SortKey, type Tx, type TxType,
} from "../../lib/financeStats";
import { ChartCanvas } from "../Chart";
import { DonutCenter, DonutTotal } from "../DonutCenter";
import { ModulePage } from "../ModulePage";
import { chartNeutrals, type Theme } from "../theme";
import { Modal, Skeleton, useToast } from "../ui";

// FINANCE: the original Habit Flow finance screen — header with month navigation, 3 KPI cards, month budget, category donut + legend,
// daily flow, 6-month trend, category budgets, toolbar and transaction list.

const INCOME = "#59C7A6";
const EXPENSE = "#D95687";

export function FinancePage() {
  return <ModulePage id="FINANCE">{({ denied }) => <FinanceView denied={denied} />}</ModulePage>;
}

type BudgetEdit = { categoryId: string | null; title: string; budgetId: string | null; amount: number };

function FinanceView({ denied }: { denied: () => void }) {
  const toast = useToast();
  const [month, setMonth] = useState(() => monthIdOf(new Date()));
  const [categories, setCategories] = useState<Category[]>([]);
  const [txs, setTxs] = useState<Tx[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [preset, setPreset] = useState<Preset>("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [modal, setModal] = useState<{ kind: "tx"; tx: Tx | null } | { kind: "delete"; tx: Tx } | { kind: "budget"; edit: BudgetEdit } | null>(null);
  const [menu, setMenu] = useState<{ tx: Tx; top: number; left: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);

  const fail = useCallback((e: unknown) => {
    if (e instanceof ModuleError && e.kind === "no_access") { denied(); return; }
    toast(e instanceof Error ? e.message : "Не получилось сохранить.", true);
  }, [denied, toast]);

  const load = useCallback(async (m: string) => {
    try {
      let cats = await loadCategories();
      if (cats.length === 0) { await seedDefaultCategories(); cats = await loadCategories(); }
      const [t, b] = await Promise.all([loadTransactions(trendStart(m), m), loadBudgets(m)]);
      setCategories(cats); setTxs(t); setBudgets(b);
    } catch (e) { fail(e); } finally { setLoaded(true); }
  }, [fail]);
  useEffect(() => { void load(month); }, [load, month]);

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const t = setTimeout(() => document.addEventListener("click", close), 0);
    return () => { clearTimeout(t); document.removeEventListener("click", close); };
  }, [menu]);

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

  async function run(action: () => Promise<void>, ok: string) {
    if (flight.current) return;       // a second click while the first save is running is ignored
    flight.current = true;
    setBusy(true);
    try { await action(); await load(month); setModal(null); toast(ok); } catch (e) { fail(e); } finally { flight.current = false; setBusy(false); }
  }

  if (!loaded) return <Skeleton />;

  const openAdd = () => setModal({ kind: "tx", tx: null });
  const budgetOverallEdit = () => setModal({ kind: "budget", edit: { categoryId: null, title: "Общий бюджет", budgetId: overall?.budgetId ?? null, amount: overall?.amount ?? 0 } });

  return (
    <div className="dashboard-content">
      <section className="panel fn-header-panel">
        <div>
          <div className="fn-title">ФИНАНСЫ</div>
          <div className="fn-month-label">{monthLabel(month)}</div>
        </div>
        <div className="fn-header-actions">
          <div className="fn-nav-controls">
            <button className="period-btn" type="button" aria-label="Предыдущий месяц" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
            <button className="wk-today-btn" type="button" onClick={() => setMonth(monthIdOf(new Date()))}>Текущий месяц</button>
            <button className="period-btn" type="button" aria-label="Следующий месяц" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
          </div>
          <button className="btn-primary" type="button" onClick={openAdd}>+ Новая операция</button>
        </div>
      </section>

      <section className="fn-kpi-row">
        <div className="fn-kpi-card fn-kpi-mint"><div className="fn-kpi-label">ДОХОДЫ</div><div className="fn-kpi-value">{formatCurrency(sum.income)}</div></div>
        <div className="fn-kpi-card fn-kpi-pink"><div className="fn-kpi-label">РАСХОДЫ</div><div className="fn-kpi-value">{formatCurrency(sum.expenses)}</div></div>
        <div className="fn-kpi-card fn-kpi-blue"><div className="fn-kpi-label">ОСТАТОК БЮДЖЕТА</div><div className={`fn-kpi-value${sum.budget > 0 && sum.budgetRemaining < 0 ? " fn-kpi-negative" : ""}`}>{sum.budget > 0 ? formatCurrency(sum.budgetRemaining) : "—"}</div></div>
      </section>

      <section className="panel fn-budget-overview-panel">
        <div className="panel-title">БЮДЖЕТ МЕСЯЦА</div>
        {sum.budget <= 0 ? (
          <div className="empty-state"><div>Общий бюджет ещё не задан</div><button className="btn-secondary" type="button" style={{ marginTop: 14 }} onClick={budgetOverallEdit}>Задать бюджет</button></div>
        ) : (
          <div>
            <div className="fn-budget-overview-row">
              <div className="fn-budget-overview-amounts"><span>{formatCurrency(sum.expenses)}</span> из <span>{formatCurrency(sum.budget)}</span></div>
              <button className="fn-cat-budget-edit" type="button" onClick={budgetOverallEdit}>Изменить</button>
            </div>
            <div className="fn-progress-track fn-progress-track-lg"><div className={`fn-progress-fill${sum.expenses > sum.budget ? " fn-progress-exceeded" : ""}`} style={{ width: `${Math.max(0, Math.min(100, sum.budgetProgress))}%` }} /></div>
            <div className={`fn-budget-status${sum.expenses > sum.budget ? " fn-budget-exceeded" : ""}`}>{sum.expenses > sum.budget ? `Бюджет превышен на ${formatCurrency(sum.expenses - sum.budget)}` : `Осталось ${formatCurrency(sum.budgetRemaining)} (${sum.budgetProgress}%)`}</div>
          </div>
        )}
      </section>

      <section className="fn-charts-row">
        <div className="panel fn-chart-panel">
          <div className="panel-title">РАСХОДЫ ПО КАТЕГОРИЯМ</div>
          {byCat.length === 0 ? <div className="empty-state"><div>Расходов в этом месяце пока нет</div></div> : (
            <div className="fn-donut-row">
              <div className="fn-donut-col">
                <div className="donut-wrap fn-donut-wrap">
                  <ChartCanvas build={() => donutConfig(donut)} />
                  {/* the centre shows a percentage (share of the month budget, or of the biggest category) - the exact total is printed below */}
                  <DonutCenter percent={sum.budget > 0 ? Math.round((sum.expenses / sum.budget) * 100) : donut[0]?.percentage ?? null} caption={sum.budget > 0 ? "бюджета" : donut[0]?.name} />
                </div>
                <DonutTotal label="Расходы за месяц" value={formatCurrency(sum.expenses)} />
              </div>
              <div className="fn-legend">
                {donut.map((c) => (
                  <div className="fn-legend-row" key={c.name}>
                    <span className="fn-legend-dot" style={{ background: c.color }} />
                    <span className="fn-legend-name">{c.name}</span>
                    <span className="fn-legend-bar-track"><span className="fn-legend-bar-fill" style={{ width: `${maxDonut > 0 ? Math.max(4, Math.round((c.amount / maxDonut) * 100)) : 0}%`, background: c.color }} /></span>
                    <span className="fn-legend-pct">{c.percentage}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="panel fn-chart-panel">
          <div className="panel-title">ДОХОДЫ И РАСХОДЫ ПО ДНЯМ</div>
          <div className="fn-chart-wrap"><ChartCanvas build={(t) => flowConfig(daily.map((d) => d.day), daily.map((d) => d.income), daily.map((d) => d.expense), 18, 15, t)} /></div>
        </div>
      </section>

      <section className="panel fn-trend-panel">
        <div className="panel-title">ДИНАМИКА ЗА 6 МЕСЯЦЕВ</div>
        <div className="fn-trend-wrap"><ChartCanvas build={(t) => flowConfig(trend.map((d) => d.label), trend.map((d) => d.income), trend.map((d) => d.expense), 24, 31, t)} /></div>
      </section>

      <section className="panel fn-budgets-panel">
        <div className="panel-title">БЮДЖЕТЫ ПО КАТЕГОРИЯМ</div>
        {expenseCategories.length === 0 ? <div className="empty-state"><div>Бюджеты по категориям пока не заданы</div></div> : (
          <div className="fn-category-budgets">
            {expenseCategories.map((c) => {
              const b = byCatBudget[c.category_id];
              return b ? (
                <div key={c.category_id} className="fn-cat-budget-row">
                  <div className="fn-cat-budget-head">
                    <div className="fn-cat-budget-name">{b.icon} {b.categoryName}</div>
                    <div className={`fn-cat-budget-amounts${b.exceeded ? " fn-cat-budget-exceeded" : ""}`}>{formatCurrency(b.spent)} / {formatCurrency(b.amount)}</div>
                  </div>
                  <div className="fn-progress-track"><div className={`fn-progress-fill${b.exceeded ? " fn-progress-exceeded" : ""}`} style={{ width: `${Math.max(0, Math.min(100, b.percent))}%`, background: b.exceeded ? "" : b.color }} /></div>
                  <div className="fn-cat-budget-foot">{b.percent}%<button className="fn-cat-budget-edit" type="button" onClick={() => setModal({ kind: "budget", edit: { categoryId: c.category_id, title: c.name, budgetId: b.budgetId, amount: b.amount } })}>Изменить</button></div>
                </div>
              ) : (
                <div key={c.category_id} className="fn-cat-budget-row fn-cat-budget-unset">
                  <div className="fn-cat-budget-head"><div className="fn-cat-budget-name">{c.icon} {c.name}</div><div className="fn-cat-budget-amounts">Бюджет не задан</div></div>
                  <button className="fn-cat-budget-edit" type="button" onClick={() => setModal({ kind: "budget", edit: { categoryId: c.category_id, title: c.name, budgetId: null, amount: 0 } })}>+ Задать бюджет</button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="panel fn-toolbar-panel">
        <input className="tk-search-input" type="text" placeholder="Поиск по описанию и категории…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Поиск" />
        <select className="tk-sort-select" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Категория">
          <option value="">Все категории</option>
          {categories.map((c) => <option key={c.category_id} value={c.name}>{c.icon} {c.name}</option>)}
        </select>
        <select className="tk-sort-select" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} aria-label="Сортировка">
          <option value="newest">Сначала новые</option>
          <option value="oldest">Сначала старые</option>
          <option value="expenseDesc">Сначала крупные расходы</option>
          <option value="incomeDesc">Сначала крупные доходы</option>
        </select>
      </section>

      <section className="panel fn-list-panel">
        <div className="grid-header-row">
          <div className="panel-title">ПОСЛЕДНИЕ ОПЕРАЦИИ</div>
          <div className="tk-filter-list">
            {FILTERS.map((f) => (
              <div key={f.key} className={`tk-filter-chip${preset === f.key ? " active" : ""}`} role="button" tabIndex={0} onClick={() => setPreset(f.key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPreset(f.key); } }}>
                <span>{f.label}</span><span className="tk-filter-count">{monthTx.filter((t) => matchesPreset(t, f.key)).length}</span>
              </div>
            ))}
          </div>
        </div>
        {monthTx.length === 0 ? (
          <div className="empty-state"><div className="empty-emoji">💰</div><div>За этот месяц операций пока нет.</div><button className="btn-primary" type="button" style={{ marginTop: 14 }} onClick={openAdd}>+ Новая операция</button></div>
        ) : visible.length === 0 ? (
          <div className="empty-state"><div>Ничего не найдено</div></div>
        ) : (
          <div className="fn-tx-list">
            {visible.map((t) => {
              const cat = categories.find((c) => c.name === t.category);
              const color = cat ? cat.color : "#8A8098";
              return (
                <div className="fn-tx-row" key={t.transaction_id}>
                  <div className="fn-tx-date">{t.tx_date.slice(8, 10)}.{t.tx_date.slice(5, 7)}</div>
                  <div className="fn-tx-desc-block" style={{ cursor: "pointer" }} onClick={() => setModal({ kind: "tx", tx: t })}>
                    <div className="fn-tx-desc">{t.description || t.category}</div>
                    {t.subcategory && <div className="fn-tx-sub">{t.subcategory}</div>}
                  </div>
                  <span className="fn-chip" style={{ background: `${color}29`, color }}>{cat ? `${cat.icon} ` : ""}{t.category}</span>
                  <div className="fn-tx-account">{t.account || "—"}</div>
                  <div className={`fn-tx-amount ${t.type === "income" ? "fn-tx-amount-income" : "fn-tx-amount-expense"}`}>{formatSigned(t.amount, t.type)}</div>
                  <button className="tk-row-menu-btn" type="button" aria-label="Действия" onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setMenu({ tx: t, top: r.bottom + 4, left: Math.max(8, r.right - 150) }); }}>⋯</button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {menu && (
        <div className="row-context-menu" style={{ top: menu.top, left: menu.left }} onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => { setMenu(null); setModal({ kind: "tx", tx: menu.tx }); }}>Редактировать</button>
          <button type="button" className="danger" onClick={() => { setMenu(null); setModal({ kind: "delete", tx: menu.tx }); }}>Удалить</button>
        </div>
      )}

      {modal?.kind === "tx" && (
        <TxModal tx={modal.tx} categories={categories} busy={busy} onClose={() => setModal(null)}
          defaultDate={month === monthIdOf(new Date()) ? `${month}-${String(new Date().getDate()).padStart(2, "0")}` : `${month}-01`}
          onSave={(input) => run(() => (modal.tx ? updateTransaction(modal.tx.transaction_id, input) : addTransaction(input)), modal.tx ? "✓ Операция сохранена" : "✓ Операция добавлена")} />
      )}
      {modal?.kind === "delete" && (
        <Modal title="Удалить операцию?" onClose={() => setModal(null)}
          actions={<><button className="btn-secondary" type="button" onClick={() => setModal(null)}>Отмена</button><button className="btn-danger" type="button" disabled={busy} onClick={() => run(() => deleteTransaction(modal.tx.transaction_id), "✓ Операция удалена")}>Удалить</button></>}>
          <div className="modal-text">Операция «{modal.tx.description || modal.tx.category}» будет удалена. Это действие нельзя отменить.</div>
        </Modal>
      )}
      {modal?.kind === "budget" && <BudgetModal edit={modal.edit} busy={busy} onClose={() => setModal(null)} onSave={(amount) => run(() => saveBudget(month, modal.edit.categoryId, amount, modal.edit.budgetId), "✓ Бюджет сохранён")} />}
    </div>
  );
}

function BudgetModal({ edit, busy, onSave, onClose }: { edit: { title: string; amount: number }; busy: boolean; onSave(a: number): void; onClose(): void }) {
  const [value, setValue] = useState(edit.amount ? String(edit.amount) : "");
  const err = value === "" ? undefined : validateBudgetAmount(value);
  return (
    <Modal title={`Бюджет: ${edit.title}`} onClose={onClose}
      actions={<><button className="btn-secondary" type="button" onClick={onClose}>Отмена</button><button className="btn-primary" type="button" disabled={busy || value === "" || !!err} onClick={() => onSave(Number(value))}>Сохранить</button></>}>
      <div className="modal-field"><label htmlFor="fnBudget">Сумма на месяц *</label><input id="fnBudget" type="number" inputMode="decimal" min={0} step="0.01" placeholder="0" autoFocus value={value} aria-invalid={!!err} onChange={(e) => setValue(e.target.value)} />{err && <div className="field-error" role="alert">{err}</div>}</div>
    </Modal>
  );
}

function TxModal({ tx, categories, busy, defaultDate, onSave, onClose }: { tx: Tx | null; categories: Category[]; busy: boolean; defaultDate: string; onSave(i: TxInput): void; onClose(): void }) {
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
  const names = categories.filter((c) => c.type === type).map((c) => c.name);
  // the picker always shows a category of the chosen type; an old category that was hidden since is kept while editing
  const current = names.includes(category) ? category : tx && tx.type === type && tx.category ? tx.category : names[0] ?? "";
  const list = current && !names.includes(current) ? [current, ...names] : names;
  const errs = validateTxForm({ amount, date, category: current });
  const touched = { amount: amount !== "", date: true, category: true };
  const valid = !errs.amount && !errs.date && !errs.category;
  const submit = () => { if (valid) onSave({ type, amount: Number(String(amount).replace(",", ".")), category: current, subcategory, tx_date: date, description, account, payment_method: method, recurring, notes }); };
  return (
    <Modal title={tx ? "Редактировать операцию" : "Новая операция"} wide onClose={onClose}
      actions={<><button className="btn-secondary" type="button" onClick={onClose}>Отмена</button><button className="btn-primary" type="button" disabled={busy || !valid} onClick={submit}>Сохранить</button></>}>
      <div className="modal-field">
        <label>Тип</label>
        <div className="tk-importance-toggle">
          <button type="button" className={`tk-importance-option${type === "expense" ? " active" : ""}`} onClick={() => setType("expense")}>Расход</button>
          <button type="button" className={`tk-importance-option${type === "income" ? " active" : ""}`} onClick={() => setType("income")}>Доход</button>
        </div>
      </div>
      <div className="tk-modal-grid">
        <div className="modal-field"><label htmlFor="fnAmount">Сумма *</label><input id="fnAmount" type="number" inputMode="decimal" min={0} step="0.01" placeholder="0" autoFocus value={amount} aria-invalid={touched.amount && !!errs.amount} onChange={(e) => setAmount(e.target.value)} />{touched.amount && errs.amount && <div className="field-error" role="alert">{errs.amount}</div>}</div>
        <div className="modal-field"><label htmlFor="fnDate">Дата *</label><input id="fnDate" type="date" min="2000-01-01" max="2100-12-31" value={date} aria-invalid={!!errs.date} onChange={(e) => setDate(e.target.value)} />{errs.date && <div className="field-error" role="alert">{errs.date}</div>}</div>
        <div className="modal-field"><label htmlFor="fnCat">Категория *</label><select id="fnCat" value={current} onChange={(e) => setCategory(e.target.value)}>{list.map((n) => { const c = categories.find((x) => x.name === n && x.type === type); return <option key={n} value={n}>{c ? `${c.icon} ` : ""}{n}</option>; })}</select></div>
        <div className="modal-field"><label htmlFor="fnSub">Подкатегория</label><input id="fnSub" type="text" maxLength={80} placeholder="Необязательно" value={subcategory} onChange={(e) => setSubcategory(e.target.value)} /></div>
        <div className="modal-field"><label htmlFor="fnAcc">Счёт</label><select id="fnAcc" value={account} onChange={(e) => setAccount(e.target.value)}>{ACCOUNTS.map((a) => <option key={a}>{a}</option>)}</select></div>
        <div className="modal-field"><label htmlFor="fnMethod">Способ оплаты</label><select id="fnMethod" value={method} onChange={(e) => setMethod(e.target.value)}>{PAYMENT_METHODS.map((a) => <option key={a}>{a}</option>)}</select></div>
      </div>
      <div className="modal-field"><label htmlFor="fnDesc">Описание</label><input id="fnDesc" type="text" maxLength={200} placeholder="Например: Продукты на неделю" value={description} onChange={(e) => setDescription(e.target.value)} /></div>
      <div className="modal-field"><label htmlFor="fnNotes">Заметки</label><textarea id="fnNotes" className="tk-textarea" maxLength={500} placeholder="Необязательно" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
      <div className="modal-field fn-checkbox-field"><label><input type="checkbox" checked={recurring} onChange={(e) => setRecurring(e.target.checked)} /> Повторяющаяся операция</label></div>
    </Modal>
  );
}

// ---- original Chart.js configurations (FinanceScripts.html: FN_initCharts) ----

function donutConfig(display: Array<{ name: string; amount: number; color: string }>): ChartConfiguration {
  return {
    type: "doughnut",
    data: { labels: display.map((c) => c.name), datasets: [{ data: display.map((c) => c.amount), backgroundColor: display.map((c) => c.color), borderWidth: 0, spacing: 3, borderRadius: 4, hoverOffset: 8 }] },
    options: { cutout: "68%", responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.label}: ${formatCurrency(c.parsed as number)}` } } }, animation: { duration: 300 } } as ChartConfiguration["options"],
  };
}

function flowConfig(labels: Array<string | number>, income: number[], expense: number[], thickness: number, maxTicks: number, theme: Theme): ChartConfiguration {
  const n = chartNeutrals(theme);
  const ds = (label: string, data: number[], color: string) => ({ label, data, backgroundColor: color, borderRadius: 4, maxBarThickness: thickness, categoryPercentage: thickness === 18 ? 0.7 : 0.6, barPercentage: 0.9 });
  return {
    type: "bar",
    data: { labels: labels.map(String), datasets: [ds("Доходы", income, INCOME), ds("Расходы", expense, EXPENSE)] },
    options: {
      responsive: true, maintainAspectRatio: false,
      scales: { x: { grid: { display: false }, ticks: { color: n.tick, maxRotation: 0, autoSkip: true, maxTicksLimit: maxTicks } }, y: { beginAtZero: true, ticks: { color: n.tick }, grid: { color: n.grid } } },
      plugins: { legend: { display: true, position: "bottom", labels: { color: n.tick, boxWidth: 10, font: { size: 11 } } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${formatCurrency(c.parsed.y ?? 0)}` } } },
      animation: { duration: 300 },
    },
  };
}
