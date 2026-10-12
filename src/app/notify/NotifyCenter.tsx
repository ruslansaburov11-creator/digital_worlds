import { useCallback, useEffect, useRef, useState } from "react";
import { useAccess } from "../access";
import { useToast } from "../ui";
import { browserTimezone, DEFAULT_SETTINGS, loadSettings, saveSettings, timezoneList, type NotifySettings } from "./api";
import { useNotify } from "./context";

// "Уведомления": the compact notification centre of the account page. Habit and task reminders are set on the habit / task
// itself; here live the device switch, the three digests, quiet hours and the time zone.
const DAYS: Array<[number, string]> = [[1, "Понедельник"], [2, "Вторник"], [3, "Среда"], [4, "Четверг"], [5, "Пятница"], [6, "Суббота"], [7, "Воскресенье"]];

export function NotifyCenter() {
  const n = useNotify();
  const { has } = useAccess();
  const toast = useToast();
  const [s, setS] = useState<NotifySettings | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const hasModule = !!(has?.HABITS || has?.TASKS);

  useEffect(() => { loadSettings().then(setS).catch((e: Error) => { toast(e.message, true); setS(DEFAULT_SETTINGS); }); }, [toast]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const change = useCallback((patch: Partial<NotifySettings>) => {
    setS((cur) => {
      const next = { ...(cur ?? DEFAULT_SETTINGS), ...patch };
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => { saveSettings(next).then(() => toast("Сохранено")).catch((e: Error) => toast(e.message, true)); }, 500);
      return next;
    });
  }, [toast]);

  async function turnOn() {
    setBusy(true);
    const r = await n.enable();
    setBusy(false);
    if (r === "ok") toast("Уведомления включены на этом устройстве");
    else if (r === "denied") toast("Браузер запретил уведомления. Разрешите их в настройках сайта.", true);
    else if (r === "dismissed") toast("Вы не дали разрешение — уведомления остались выключены.", true);
    else toast("Не получилось включить уведомления.", true);
  }

  const device = (() => {
    if (n.support.state === "needs-install") {
      return (
        <div className="nc-note">
          <b>На iPhone и iPad уведомления работают только у сайта, добавленного на экран «Домой».</b>
          <ol>
            <li>Откройте <b>app.ruslanvale.com</b> в Safari.</li>
            <li>Нажмите «Поделиться» и выберите «На экран “Домой”».</li>
            <li>Откройте Life Dashboard с иконки на экране и вернитесь сюда: появится кнопка «Включить уведомления».</li>
          </ol>
          <span className="nc-muted">Нужна iOS 16.4 или новее.</span>
        </div>
      );
    }
    if (n.support.state === "unsupported") return <div className="nc-note">{n.support.reason}</div>;
    if (n.perm === "denied") return <div className="nc-note"><b>Уведомления заблокированы в браузере.</b> Разрешите их для этого сайта в настройках браузера (значок замка рядом с адресом), затем обновите страницу.</div>;
    if (n.subscribed) {
      return (
        <div className="nc-row">
          <div><b>Уведомления включены на этом устройстве</b><div className="nc-muted">Напоминания придут сюда, даже когда сайт закрыт.</div></div>
          <button className="btn-secondary" type="button" disabled={busy} onClick={async () => { setBusy(true); await n.disable(); setBusy(false); toast("Уведомления выключены на этом устройстве"); }}>Выключить</button>
        </div>
      );
    }
    return (
      <div className="nc-row">
        <div><b>Хотите, чтобы Life Dashboard напоминал о привычках и задачах?</b><div className="nc-muted">Браузер спросит разрешение только после нажатия кнопки.</div></div>
        <button className="btn-primary" type="button" disabled={busy || n.subscribed === null} onClick={turnOn}>Включить уведомления</button>
      </div>
    );
  })();

  const tzs = n.timezone ? timezoneList() : [];
  const tzOptions = n.timezone && !tzs.includes(n.timezone) ? [n.timezone, ...tzs] : tzs;
  const browserTz = browserTimezone();

  return (
    <section className="panel nc-panel">
      <div className="panel-title">УВЕДОМЛЕНИЯ</div>
      {device}

      {s && (
        <div className="nc-settings">
          {!hasModule && <div className="nc-muted">Сводки строятся по привычкам и задачам: откройте модуль «Привычки» или «Задачи».</div>}

          <div className="nc-block">
            <label className="check-line"><input type="checkbox" checked={s.morning_enabled} onChange={(e) => change({ morning_enabled: e.target.checked })} /><span><b>Утренняя сводка</b> — что запланировано на сегодня</span></label>
            {s.morning_enabled && <div className="nc-fields"><div className="modal-field"><label htmlFor="ncMt">Во сколько</label><input id="ncMt" type="time" value={s.morning_time} onChange={(e) => e.target.value && change({ morning_time: e.target.value })} /></div></div>}
          </div>

          <div className="nc-block">
            <label className="check-line"><input type="checkbox" checked={s.evening_enabled} onChange={(e) => change({ evening_enabled: e.target.checked })} /><span><b>Вечерний итог</b> — что осталось закрыть</span></label>
            {s.evening_enabled && <div className="nc-fields"><div className="modal-field"><label htmlFor="ncEt">Во сколько</label><input id="ncEt" type="time" value={s.evening_time} onChange={(e) => e.target.value && change({ evening_time: e.target.value })} /></div></div>}
          </div>

          <div className="nc-block">
            <label className="check-line"><input type="checkbox" checked={s.weekly_enabled} onChange={(e) => change({ weekly_enabled: e.target.checked })} /><span><b>Итоги недели</b> — привычки, задачи, лучший день, расходы</span></label>
            {s.weekly_enabled && (
              <div className="nc-fields">
                <div className="modal-field"><label htmlFor="ncWd">День</label><select id="ncWd" value={s.weekly_day} onChange={(e) => change({ weekly_day: Number(e.target.value) })}>{DAYS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                <div className="modal-field"><label htmlFor="ncWt">Во сколько</label><input id="ncWt" type="time" value={s.weekly_time} onChange={(e) => e.target.value && change({ weekly_time: e.target.value })} /></div>
              </div>
            )}
          </div>

          <div className="nc-block">
            <label className="check-line"><input type="checkbox" checked={s.quiet_enabled} onChange={(e) => change({ quiet_enabled: e.target.checked })} /><span><b>Тихие часы</b> — без напоминаний о привычках и задачах</span></label>
            {s.quiet_enabled && (
              <div className="nc-fields">
                <div className="modal-field"><label htmlFor="ncQs">С</label><input id="ncQs" type="time" value={s.quiet_start} onChange={(e) => e.target.value && change({ quiet_start: e.target.value })} /></div>
                <div className="modal-field"><label htmlFor="ncQe">До</label><input id="ncQe" type="time" value={s.quiet_end} onChange={(e) => e.target.value && change({ quiet_end: e.target.value })} /></div>
              </div>
            )}
          </div>

          <div className="nc-block">
            <div className="modal-field">
              <label htmlFor="ncTz">Часовой пояс</label>
              <select id="ncTz" value={n.timezone ?? ""} disabled={!n.timezone} onChange={(e) => n.setTimezone(e.target.value).then(() => toast("Часовой пояс сохранён")).catch((er: Error) => toast(er.message, true))}>
                {!n.timezone && <option value="">Загрузка…</option>}
                {tzOptions.map((z) => <option key={z} value={z}>{z}</option>)}
              </select>
            </div>
            {n.timezone && n.timezone !== browserTz && (
              <div className="nc-muted">Ваше устройство сейчас в поясе {browserTz}. <button className="text-link nc-link" type="button" onClick={() => n.setTimezone(browserTz).then(() => toast("Часовой пояс сохранён")).catch((er: Error) => toast(er.message, true))}>Использовать его</button></div>
            )}
            <div className="nc-muted">Все времена напоминаний считаются по этому поясу. Напоминания о конкретной привычке или задаче задаются в самой привычке или задаче.</div>
          </div>
        </div>
      )}
    </section>
  );
}
