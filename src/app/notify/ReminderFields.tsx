import { Link } from "../router";
import { useNotify } from "./context";

// Reminder fields of the habit modal and the task modal. The data is saved in the habit / task row itself (no second copy).
const DAY_LABELS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export function DeviceHint() {
  const n = useNotify();
  const timezone = n.timezone ?? "…";
  const needsSetup = n.support.state !== "ok" || n.perm !== "granted" || n.subscribed === false;
  return (
    <div className="rm-hint">
      Время — по часовому поясу {timezone}.{" "}
      {needsSetup && <>Чтобы напоминания приходили, <Link to="/account" className="text-link">включите уведомления в разделе «Аккаунт»</Link>.</>}
    </div>
  );
}

export interface HabitReminderState { enabled: boolean; time: string; days: number[]; repeat: string }
export const habitReminderInitial = (h: { reminder_enabled: boolean; reminder_time: string | null; reminder_days: number[]; reminder_repeat_minutes: number | null } | null): HabitReminderState => ({
  enabled: h?.reminder_enabled ?? false,
  time: h?.reminder_time ? h.reminder_time.slice(0, 5) : "20:00",
  days: h?.reminder_days?.length ? h.reminder_days : [1, 2, 3, 4, 5, 6, 7],
  repeat: h?.reminder_repeat_minutes ? String(h.reminder_repeat_minutes) : "",
});

export function HabitReminderFields({ value, onChange }: { value: HabitReminderState; onChange(v: HabitReminderState): void }) {
  const set = (p: Partial<HabitReminderState>) => onChange({ ...value, ...p });
  return (
    <div className="rm-box">
      <label className="check-line"><input type="checkbox" checked={value.enabled} onChange={(e) => set({ enabled: e.target.checked })} /><span><b>Напоминать</b></span></label>
      {value.enabled && (
        <div className="rm-fields">
          <div className="modal-field"><label htmlFor="rmTime">Время</label><input id="rmTime" type="time" value={value.time} onChange={(e) => e.target.value && set({ time: e.target.value })} /></div>
          <div className="modal-field">
            <label>Дни недели</label>
            <div className="rm-days" role="group" aria-label="Дни недели">
              {DAY_LABELS.map((l, i) => {
                const d = i + 1, on = value.days.includes(d);
                return <button key={d} type="button" className={`rm-day${on ? " on" : ""}`} aria-pressed={on} onClick={() => set({ days: on ? value.days.filter((x) => x !== d) : [...value.days, d].sort() })}>{l}</button>;
              })}
            </div>
          </div>
          <div className="modal-field">
            <label htmlFor="rmRep">Повторить, если не отмечено</label>
            <select id="rmRep" value={value.repeat} onChange={(e) => set({ repeat: e.target.value })}>
              <option value="">Не повторять</option>
              <option value="30">Через 30 минут (до 2 раз)</option>
              <option value="60">Через час (до 2 раз)</option>
              <option value="120">Через 2 часа (до 2 раз)</option>
            </select>
          </div>
          <div className="rm-hint">Если привычка уже отмечена или месячная цель достигнута, напоминание не придёт.</div>
          <DeviceHint />
        </div>
      )}
    </div>
  );
}

export interface TaskReminderState { enabled: boolean; at: string; before: string }
const pad = (n: number) => String(n).padStart(2, "0");
/** ISO instant -> value of <input type="datetime-local"> in the browser's local time */
export const isoToLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const localInputToIso = (v: string) => (v ? new Date(v).toISOString() : null);

export const taskReminderInitial = (t: { reminder_enabled: boolean; reminder_at: string | null; reminder_before_days: number | null } | null): TaskReminderState => ({
  enabled: t?.reminder_enabled ?? false,
  at: isoToLocalInput(t?.reminder_at ?? null),
  before: t?.reminder_before_days === null || t?.reminder_before_days === undefined ? "" : String(t.reminder_before_days),
});

export function TaskReminderFields({ value, onChange, hasDue, errors }: { value: TaskReminderState; onChange(v: TaskReminderState): void; hasDue: boolean; errors?: { at?: string; before?: string } }) {
  const set = (p: Partial<TaskReminderState>) => onChange({ ...value, ...p });
  return (
    <div className="rm-box">
      <label className="check-line"><input type="checkbox" checked={value.enabled} onChange={(e) => set({ enabled: e.target.checked })} /><span><b>Напомнить о задаче</b></span></label>
      {value.enabled && (
        <div className="rm-fields">
          <div className="tk-modal-grid">
            <div className="modal-field"><label htmlFor="rmAt">Напомнить в</label><input id="rmAt" type="datetime-local" value={value.at} aria-invalid={!!errors?.at} onChange={(e) => set({ at: e.target.value })} />{errors?.at && <div className="field-error" role="alert">{errors.at}</div>}</div>
            <div className="modal-field">
              <label htmlFor="rmBefore">Перед дедлайном (в 9:00)</label>
              <select id="rmBefore" value={hasDue ? value.before : ""} disabled={!hasDue} onChange={(e) => set({ before: e.target.value })}>
                <option value="">Не напоминать</option>
                <option value="0">В день дедлайна</option>
                <option value="1">За 1 день</option>
                <option value="2">За 2 дня</option>
                <option value="3">За 3 дня</option>
                <option value="7">За неделю</option>
              </select>
              {errors?.before && <div className="field-error" role="alert">{errors.before}</div>}
            </div>
          </div>
          {!hasDue && <div className="rm-hint">Чтобы напомнить перед дедлайном, укажите дедлайн задачи.</div>}
          <div className="rm-hint">Выполненную задачу напоминание не побеспокоит. Выключить его можно снятием галочки.</div>
          <DeviceHint />
        </div>
      )}
    </div>
  );
}
