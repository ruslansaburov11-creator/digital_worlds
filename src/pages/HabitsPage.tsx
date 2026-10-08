import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { AppShell } from "../components/AppShell";
import { useAuth } from "../lib/auth";
import { callApi } from "../lib/api";
import { startPurchase } from "../lib/purchase";
import { SALES_ENABLED, SALES_SOON_LABEL } from "../lib/sales";
import { computeStats, daysInMonth } from "../lib/habitStats";
import { addHabit, dateKey, HabitsError, loadHabits, loadMonthLogs, setActive, setDone, updateHabit, type Habit, type HabitInput } from "../lib/habitsApi";

const MONTHS = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const EMOJI = ["💧", "🏃", "📚", "🧘", "🥗", "😴", "✍️", "🎯", "💪", "🚶"];
const PRESETS: HabitInput[] = [
  { emoji: "💧", name: "Вода", target: 28 },
  { emoji: "🏃", name: "Спорт", target: 12 },
  { emoji: "📚", name: "Чтение", target: 20 },
];

type Access = "checking" | "yes" | "no";

export function HabitsPage() {
  const { session, loading: authLoading } = useAuth();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [access, setAccess] = useState<Access>("checking");
  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogsState] = useState<Record<string, Set<number>>>({});
  const logsRef = useRef<Record<string, Set<number>>>({});   // the freshest state, readable synchronously (quick consecutive clicks)
  const setLogs = useCallback((l: Record<string, Set<number>>) => { logsRef.current = l; setLogsState(l); }, []);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Habit | "new" | null>(null);
  const [showArchive, setShowArchive] = useState(false);
  const [buying, setBuying] = useState(false);

  // 1) does this user have the module? (the server answers from the entitlements; the data below is protected separately by RLS)
  useEffect(() => {
    if (authLoading) return;
    if (!session) { window.location.replace("/login?next=/app/habits"); return; }
    callApi<{ has_access: boolean }>("user-api", "GET", "/access/HABITS")
      .then((r) => setAccess(r.has_access ? "yes" : "no"))
      .catch((e: Error) => { setError(e.message); setAccess("no"); });
  }, [authLoading, session]);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const [h, l] = await Promise.all([loadHabits(), loadMonthLogs(year, month)]);
      setHabits(h);
      setLogs(l);
      setError(null);
    } catch (e) {
      if (e instanceof HabitsError && e.kind === "no_access") setAccess("no");
      else setError(e instanceof Error ? e.message : "Ошибка загрузки.");
    } finally {
      setBusy(false);
    }
  }, [year, month, setLogs]);

  useEffect(() => { if (access === "yes") void refresh(); }, [access, refresh]);

  const active = useMemo(() => habits.filter((h) => h.active), [habits]);
  const archived = useMemo(() => habits.filter((h) => !h.active), [habits]);
  const stats = useMemo(() => computeStats(active, logs, year, month), [active, logs, year, month]);
  const dim = daysInMonth(year, month);
  const today = new Date();
  const isCurrent = year === today.getFullYear() && month === today.getMonth() + 1;

  async function toggle(h: Habit, day: number) {
    if (day > stats.asOfDay) return;
    const has = logsRef.current[h.habit_id]?.has(day) ?? false;
    const next = new Set(logsRef.current[h.habit_id] ?? []);
    if (has) next.delete(day); else next.add(day);
    setLogs({ ...logsRef.current, [h.habit_id]: next });   // optimistic: the grid answers instantly
    try {
      await setDone(h.habit_id, dateKey(year, month, day), !has);
    } catch (e) {
      const back = new Set(logsRef.current[h.habit_id] ?? []);
      if (has) back.add(day); else back.delete(day);
      setLogs({ ...logsRef.current, [h.habit_id]: back });
      setError(e instanceof Error ? e.message : "Не получилось сохранить.");
    }
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    try { await action(); await refresh(); setEditing(null); } catch (e) { setError(e instanceof Error ? e.message : "Не получилось сохранить."); setBusy(false); }
  }

  const nextSort = () => habits.reduce((m, h) => Math.max(m, h.sort_order), 0) + 1;
  const shift = (d: number) => {
    const t = new Date(year, month - 1 + d, 1);
    setYear(t.getFullYear());
    setMonth(t.getMonth() + 1);
  };

  if (access === "checking") return <AppShell wide><p className="app-muted">Загружаем…</p></AppShell>;

  if (access === "no") {
    return (
      <AppShell>
        <section className="app-card auth-card">
          <h1>Трекер привычек</h1>
          <p className="app-muted">У вас пока нет доступа к этому модулю. Если вы уже оплатили, подождите минуту и обновите страницу. Ваши данные сохраняются и вернутся, когда доступ будет открыт.</p>
          {error && <p className="app-error">{error}</p>}
          <button className="btn btn-primary" disabled={buying || !SALES_ENABLED} onClick={async () => { setBuying(true); const m = await startPurchase("habit-tracker"); if (m) { setError(m); setBuying(false); } }}>
            {!SALES_ENABLED ? SALES_SOON_LABEL : buying ? "Переходим к оплате…" : "Купить доступ"}
          </button>
          <p><a href="/app">В личный кабинет</a></p>
        </section>
      </AppShell>
    );
  }

  return (
    <AppShell wide>
      <div className="habits-top">
        <h1>Трекер привычек</h1>
        <div className="habits-month">
          <button className="app-icon-btn" onClick={() => shift(-1)} aria-label="Предыдущий месяц">‹</button>
          <strong>{MONTHS[month - 1]} {year}</strong>
          <button className="app-icon-btn" onClick={() => shift(1)} aria-label="Следующий месяц">›</button>
        </div>
        <button className="btn btn-primary" onClick={() => setEditing("new")}>+ Привычка</button>
      </div>

      {error && <p className="app-error" role="alert" onClick={() => setError(null)}>{error}</p>}

      <div className="kpi-row">
        <div className="app-card kpi"><span>Выполнено</span><b>{stats.kpi.done}</b></div>
        <div className="app-card kpi"><span>Осталось</span><b>{stats.kpi.remaining}</b></div>
        <div className="app-card kpi"><span>Дней в месяце</span><b>{stats.kpi.days}</b></div>
        <div className="app-card kpi kpi-main"><span>Прогресс</span><b>{stats.kpi.progress}%</b></div>
      </div>

      {active.length === 0 && !busy ? (
        <section className="app-card auth-card">
          <h2>Добавьте первую привычку</h2>
          <p className="app-muted">Начните с одной-двух простых привычек. Можно взять готовые примеры и потом изменить.</p>
          <div className="habits-actions">
            <button className="btn btn-primary" onClick={() => setEditing("new")}>Создать привычку</button>
            <button className="btn" onClick={() => run(async () => { let s = nextSort(); for (const p of PRESETS) await addHabit(p, s++); })}>Добавить 3 примера</button>
          </div>
        </section>
      ) : (
        <div className="habit-grid-wrap app-card">
          <table className="habit-grid">
            <thead>
              <tr>
                <th className="habit-name-col">Привычка</th>
                {Array.from({ length: dim }, (_, i) => <th key={i} className={isCurrent && i + 1 === today.getDate() ? "today" : ""}>{i + 1}</th>)}
              </tr>
            </thead>
            <tbody>
              {active.map((h) => {
                const s = stats.habits[h.habit_id];
                return (
                  <tr key={h.habit_id}>
                    <td className="habit-name-col">
                      <button className="habit-name" onClick={() => setEditing(h)} title="Изменить">
                        <span className="habit-emoji">{h.emoji}</span>{h.name}
                      </button>
                      <div className="habit-sub"><b>{s.completed}/{s.possible}</b> · {s.percent}% · 🔥{s.currentStreak}</div>
                    </td>
                    {Array.from({ length: dim }, (_, i) => {
                      const day = i + 1;
                      const done = logs[h.habit_id]?.has(day) ?? false;
                      const future = day > stats.asOfDay;
                      return (
                        <td key={day} className={isCurrent && day === today.getDate() ? "today" : ""}>
                          <button className={`cell ${done ? "done" : ""}`} disabled={future} onClick={() => toggle(h, day)} aria-label={`${h.name}, ${day} ${MONTHS[month - 1]}: ${done ? "выполнено" : "не выполнено"}`} aria-pressed={done}>
                            {done ? "✓" : ""}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td className="habit-name-col">За день</td>
                {stats.daily.slice(0, dim).map((d) => <td key={d.day} className="daily">{d.count || ""}</td>)}
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {archived.length > 0 && (
        <div className="archive">
          <button className="app-link" onClick={() => setShowArchive((v) => !v)}>{showArchive ? "Скрыть архив" : `Архив (${archived.length})`}</button>
          {showArchive && (
            <ul>
              {archived.map((h) => (
                <li key={h.habit_id}><span>{h.emoji} {h.name}</span><button className="app-link" onClick={() => run(() => setActive(h.habit_id, true, nextSort()))}>Вернуть</button></li>
              ))}
            </ul>
          )}
        </div>
      )}

      {editing && (
        <HabitForm
          habit={editing === "new" ? null : editing}
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={(input) => run(() => (editing === "new" ? addHabit(input, nextSort()) : updateHabit(editing.habit_id, input)))}
          onArchive={editing === "new" ? undefined : () => run(() => setActive(editing.habit_id, false))}
        />
      )}
    </AppShell>
  );
}

export function HabitForm({ habit, busy, onSave, onCancel, onArchive }: { habit: Habit | null; busy: boolean; onSave(i: HabitInput): void; onCancel(): void; onArchive?: () => void }) {
  const [emoji, setEmoji] = useState(habit?.emoji ?? "⭐");
  const [name, setName] = useState(habit?.name ?? "");
  const [target, setTarget] = useState(String(habit?.target ?? 20));
  function submit(e: FormEvent) {
    e.preventDefault();
    onSave({ emoji, name, target: Number(target) });
  }
  return (
    <div className="modal-back" onClick={onCancel}>
      <form className="app-card modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>{habit ? "Изменить привычку" : "Новая привычка"}</h2>
        <div className="emoji-row">{EMOJI.map((e) => <button type="button" key={e} className={`emoji ${e === emoji ? "on" : ""}`} onClick={() => setEmoji(e)}>{e}</button>)}</div>
        <label>Эмодзи<input value={emoji} onChange={(e) => setEmoji(e.target.value)} maxLength={8} /></label>
        <label>Название<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoFocus /></label>
        <label>Цель: дней в месяц (0 — каждый день)<input type="number" min={0} max={31} value={target} onChange={(e) => setTarget(e.target.value)} /></label>
        <div className="habits-actions">
          <button className="btn btn-primary" disabled={busy || !name.trim()}>Сохранить</button>
          <button type="button" className="btn" onClick={onCancel}>Отмена</button>
          {onArchive && <button type="button" className="app-link danger" onClick={onArchive} disabled={busy}>В архив</button>}
        </div>
      </form>
    </div>
  );
}
