import { useState } from "react";
import { useAccess } from "../access";
import { useToast } from "../ui";
import { useNotify } from "./context";

// A calm one-time invitation shown on the working screens. The browser permission dialog is never shown by itself:
// it appears only after the person presses "Включить уведомления" here (or in the notification centre).
const KEY = "ld_notify_prompt_dismissed";
const recently = () => { try { const t = Number(localStorage.getItem(KEY) || 0); return Date.now() - t < 14 * 86400e3; } catch { return false; } };

export function NotifyPrompt() {
  const n = useNotify();
  const { has } = useAccess();
  const toast = useToast();
  const [hidden, setHidden] = useState(recently);
  const [busy, setBusy] = useState(false);
  const usable = !!(has?.HABITS || has?.TASKS);
  if (hidden || !usable || n.support.state !== "ok" || n.perm !== "default" || n.subscribed !== false) return null;

  const dismiss = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* ignore */ } setHidden(true); };
  return (
    <section className="panel notify-prompt" role="region" aria-label="Уведомления">
      <div>
        <div className="np-title">Хотите, чтобы Life Dashboard напоминал о привычках и задачах?</div>
        <div className="np-text">Напомним вовремя и только о том, что ещё не сделано. Настроить можно в любой момент.</div>
      </div>
      <div className="np-actions">
        <button className="btn-secondary" type="button" onClick={dismiss}>Не сейчас</button>
        <button className="btn-primary" type="button" disabled={busy} onClick={async () => {
          setBusy(true);
          const r = await n.enable();
          setBusy(false);
          if (r === "ok") { toast("Уведомления включены. Время напоминаний задаётся в привычках и задачах."); dismiss(); }
          else if (r === "denied") { toast("Браузер запретил уведомления.", true); dismiss(); }
          else if (r === "failed") toast("Не получилось включить уведомления.", true);
        }}>Включить уведомления</button>
      </div>
    </section>
  );
}
