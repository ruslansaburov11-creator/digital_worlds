import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../lib/auth";
import { ApiError, callApi } from "../../lib/api";
import { Link } from "../router";
import { Shell } from "../Shell";
import { Skeleton } from "../ui";

// Owner-only mini admin: find a person by e-mail, give or take away access. Every action goes through the existing admin-api
// (which re-checks OWNER in the database and writes the audit row); this page never holds any server key.

const MODULES: Array<{ id: string; name: string }> = [
  { id: "HABITS", name: "Привычки" }, { id: "TASKS", name: "Задачи" }, { id: "TODAY", name: "Сегодня" },
  { id: "WEEK", name: "Неделя" }, { id: "FINANCE", name: "Финансы" }, { id: "ANALYTICS", name: "Аналитика" },
];
const NAME = Object.fromEntries(MODULES.map((m) => [m.id, m.name]));

interface UserRow { user_id: string; email: string; email_verified: boolean; role: "OWNER" | "CUSTOMER"; status: string; is_test: boolean }
interface Ent { entitlement_id: string; module_id: string; status: string; source: string; starts_at: string; expires_at: string | null; revoked_at: string | null }
type Term = "7" | "30" | "custom" | "date" | "unlimited";

const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ru-RU", { dateStyle: "short", timeStyle: "short" }) : "без срока");
const live = (e: Ent) => e.status === "ACTIVE" && !e.revoked_at && new Date(e.starts_at).getTime() <= Date.now() && (!e.expires_at || new Date(e.expires_at).getTime() > Date.now());

export function AdminPage() {
  const { session, loading } = useAuth();
  const [state, setState] = useState<"checking" | "owner" | "denied">("checking");

  useEffect(() => {
    if (loading) return;
    if (!session) { window.location.replace("/login?next=/admin"); return; }
    callApi("admin-api", "GET", "/users?limit=1").then(() => setState("owner")).catch(() => setState("denied"));
  }, [loading, session]);

  if (state === "checking") return <Shell><Skeleton rows={2} /></Shell>;
  // a customer gets exactly what a missing page looks like: nothing about an admin area is revealed
  if (state === "denied") return <Shell><div className="auth-wrap"><section className="panel auth-card"><div className="tk-title">СТРАНИЦА НЕ НАЙДЕНА</div><p><Link to="/habits" className="text-link">В Life Dashboard</Link></p></section></div></Shell>;
  return <Shell><AdminView /></Shell>;
}

function AdminView() {
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<UserRow[]>([]);
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState<UserRow | null>(null);
  const [ents, setEnts] = useState<Ent[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [full, setFull] = useState(true);
  const [mods, setMods] = useState<string[]>([]);
  const [term, setTerm] = useState<Term>("30");
  const [days, setDays] = useState("14");
  const [until, setUntil] = useState("");

  const say = (ok: boolean, text: string) => setMsg({ ok, text });
  const fail = (e: unknown) => say(false, e instanceof ApiError ? e.message : "Не получилось. Попробуйте ещё раз.");

  const loadEnts = useCallback(async (u: UserRow) => {
    const r = await callApi<{ entitlements: Ent[] }>("admin-api", "GET", `/users/${u.user_id}/entitlements`);
    setEnts(r.entitlements);
  }, []);

  async function search(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await callApi<{ users: UserRow[] }>("admin-api", "GET", `/users?limit=20${query.trim() ? `&email=${encodeURIComponent(query.trim())}` : ""}`);
      setUsers(r.users); setSearched(true);
      if (selected) setSelected(r.users.find((u) => u.user_id === selected.user_id) ?? null);
    } catch (err) { fail(err); } finally { setBusy(false); }
  }
  useEffect(() => { void search(); }, []); // eslint-disable-line

  async function pick(u: UserRow) {
    setSelected(u); setEmail(u.email); setMsg(null);
    try { await loadEnts(u); } catch (err) { fail(err); }
  }

  async function grant(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const chosen = full ? MODULES.map((m) => m.id) : mods;
    if (!email.trim()) return say(false, "Введите email.");
    if (chosen.length === 0) return say(false, "Выберите хотя бы один модуль.");
    let expires_at: string | null = null;
    if (term === "7" || term === "30" || term === "custom") {
      const n = term === "custom" ? Math.floor(Number(days)) : Number(term);
      if (!Number.isFinite(n) || n < 1 || n > 3650) return say(false, "Число дней: от 1 до 3650.");
      expires_at = new Date(Date.now() + n * 86400e3).toISOString();
    } else if (term === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(until)) return say(false, "Выберите дату.");
      const end = new Date(`${until}T23:59:00`);
      if (!(end.getTime() > Date.now())) return say(false, "Дата должна быть в будущем.");
      expires_at = end.toISOString();
    }
    setBusy(true);
    try {
      const found = await callApi<{ users: UserRow[] }>("admin-api", "GET", `/users?limit=20&email=${encodeURIComponent(email.trim())}`);
      const user = found.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
      if (!user) return say(false, "Такого аккаунта нет: человек должен сначала зарегистрироваться.");
      if (!user.email_verified) return say(false, "Этот человек ещё не подтвердил почту.");
      await callApi("admin-api", "POST", "/entitlements/grant", { user_id: user.user_id, modules: chosen, ...(expires_at ? { expires_at } : {}), note: "owner grant (admin page)" });
      // a free grant to a customer marks the account as a test account (the owner's own account is left alone)
      if (!user.is_test && user.role === "CUSTOMER") await callApi("admin-api", "POST", `/users/${user.user_id}/test-flag`, { is_test: true });
      await search();
      await pick({ ...user, is_test: user.is_test || user.role === "CUSTOMER" });
      say(true, `Готово: ${user.email} — ${full ? "FULL (6 модулей)" : chosen.map((m) => NAME[m]).join(", ")}, ${expires_at ? `до ${fmt(expires_at)}` : "без срока"}.`);
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  async function revoke(en: Ent) {
    if (!selected) return;
    setBusy(true); setMsg(null);
    try {
      await callApi("admin-api", "POST", `/entitlements/${en.entitlement_id}/revoke`, { reason: "revoked by owner (admin page)" });
      await loadEnts(selected);
      say(true, `Доступ «${NAME[en.module_id] ?? en.module_id}» отозван.`);
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  const liveEnts = ents.filter(live);

  return (
    <div className="dashboard-content">
      <section className="panel tk-header-panel"><div className="tk-header-text"><div className="tk-title">АДМИНКА</div><div className="tk-subtitle">Только для владельца. Пользователи и выдача доступа.</div></div></section>
      {msg && <div className={`panel note-panel ${msg.ok ? "adm-ok" : "form-error"}`} role="status" onClick={() => setMsg(null)}>{msg.text}</div>}

      <div className="adm-cols">
        <section className="panel">
          <div className="panel-title">ПОЛЬЗОВАТЕЛИ</div>
          <form className="adm-search" onSubmit={search}>
            <input className="tk-search-input" type="search" placeholder="Поиск по email" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Поиск по email" />
            <button className="btn-secondary" disabled={busy}>Найти</button>
          </form>
          {searched && users.length === 0 && <p className="muted-text">Никого не найдено</p>}
          <ul className="adm-users">
            {users.map((u) => (
              <li key={u.user_id}>
                <button className={`adm-user ${selected?.user_id === u.user_id ? "on" : ""}`} onClick={() => pick(u)}>
                  <span>{u.email}</span>
                  <small className="muted-text">{u.role === "OWNER" ? "OWNER" : "CUSTOMER"} · тестер: {u.is_test ? "да" : "нет"}{u.email_verified ? "" : " · почта не подтверждена"}</small>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <div className="panel-title">ВЫДАТЬ ДОСТУП</div>
          <form className="adm-grant" onSubmit={grant}>
            <div className="modal-field"><label htmlFor="admEmail">Email</label><input id="admEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tester@example.com" required /></div>
            <fieldset>
              <legend>Доступ</legend>
              <label className="check-line"><input type="radio" checked={full} onChange={() => setFull(true)} />FULL (все 6 модулей)</label>
              <label className="check-line"><input type="radio" checked={!full} onChange={() => setFull(false)} />Выбрать модули</label>
              {!full && <div className="adm-mods">{MODULES.map((m) => <label key={m.id} className="check-line"><input type="checkbox" checked={mods.includes(m.id)} onChange={(e) => setMods(e.target.checked ? [...mods, m.id] : mods.filter((x) => x !== m.id))} />{m.name}</label>)}</div>}
            </fieldset>
            <fieldset>
              <legend>Срок</legend>
              <div className="adm-terms">
                {([["7", "7 дней"], ["30", "30 дней"], ["custom", "Свои дни"], ["date", "До даты"], ["unlimited", "Безлимитно"]] as Array<[Term, string]>).map(([k, label]) => (
                  <button type="button" key={k} className={`tk-filter-chip${term === k ? " active" : ""}`} onClick={() => setTerm(k)}>{label}</button>
                ))}
              </div>
              {term === "custom" && <div className="modal-field"><label htmlFor="admDays">Дней</label><input id="admDays" type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} /></div>}
              {term === "date" && <div className="modal-field"><label htmlFor="admUntil">Действует до</label><input id="admUntil" type="date" value={until} onChange={(e) => setUntil(e.target.value)} /></div>}
            </fieldset>
            <button className="btn-primary" disabled={busy}>Выдать доступ</button>
          </form>
        </section>
      </div>

      {selected && (
        <section className="panel">
          <div className="panel-title">ПРАВА: {selected.email}</div>
          <p className="muted-text">{selected.role} · тестер: {selected.is_test ? "да" : "нет"}</p>
          {liveEnts.length === 0 ? <p className="muted-text">Активных прав нет</p> : (
            <ul className="adm-ents">
              {liveEnts.map((en) => (
                <li key={en.entitlement_id}>
                  <b>{NAME[en.module_id] ?? en.module_id}</b>
                  <span className="muted-text">{en.source === "PURCHASE" ? "PURCHASE" : "OWNER_GRANT"}{en.source !== "PURCHASE" && en.source !== "OWNER_GRANT" ? ` (${en.source})` : ""}</span>
                  <span className="muted-text">с {fmt(en.starts_at)} · до {fmt(en.expires_at)}</span>
                  {en.source !== "PURCHASE" && <button className="btn-danger adm-revoke" disabled={busy} onClick={() => revoke(en)}>Отозвать доступ</button>}
                </li>
              ))}
            </ul>
          )}
          {ents.some((e) => !live(e)) && <p className="muted-text adm-old">Прошлые и отозванные права не показаны; данные пользователя не удаляются и вернутся при новой выдаче.</p>}
        </section>
      )}
    </div>
  );
}
