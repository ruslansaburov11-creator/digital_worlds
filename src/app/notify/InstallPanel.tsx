import { useEffect, useState } from "react";
import { canPromptInstall, onInstallChange, promptInstall } from "../pwa";
import { isIOS, isStandalone } from "./push";
import { inTelegram } from "../telegram";

/** "Приложение на телефоне": how to put Life Dashboard on the Home Screen (it then opens like an app, without the browser bar). */
export function InstallPanel() {
  const [, tick] = useState(0);
  useEffect(() => onInstallChange(() => tick((n) => n + 1)), []);
  if (isStandalone() || inTelegram()) return null;
  return (
    <section className="panel nc-panel">
      <div className="panel-title">ПРИЛОЖЕНИЕ НА ТЕЛЕФОНЕ</div>
      {canPromptInstall() ? (
        <div className="nc-row">
          <div><b>Установите Life Dashboard</b><div className="nc-muted">Откроется как отдельное приложение, без адресной строки.</div></div>
          <button className="btn-primary" type="button" onClick={() => void promptInstall()}>Установить</button>
        </div>
      ) : isIOS() ? (
        <div className="nc-note">
          <b>Добавьте на экран «Домой»:</b>
          <ol>
            <li>Откройте этот сайт в Safari.</li>
            <li>Нажмите «Поделиться» и выберите «На экран “Домой”».</li>
            <li>Запускайте Life Dashboard с иконки: он откроется как приложение. Так же заработают уведомления.</li>
          </ol>
        </div>
      ) : (
        <div className="nc-note">В меню браузера выберите «Установить приложение» (Chrome, Edge) или «Добавить на главный экран» (Android). Life Dashboard откроется как отдельное приложение.</div>
      )}
    </section>
  );
}
