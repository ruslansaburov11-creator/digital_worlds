import { Link } from "../router";
import { MODULES } from "../meta";
import { Shell } from "../Shell";

/** An information screen inside the Mini App (and the app): what Life Dashboard is. No prices, no purchase. */
export function AboutPage() {
  return (
    <Shell>
      <div className="dashboard">
        <section className="panel">
          <div className="panel-title">О LIFE DASHBOARD</div>
          <p className="muted-text">Система для привычек, задач, планирования, финансов и аналитики. Всё связано в одном приложении: день → неделя → задачи → привычки → аналитика.</p>
        </section>
        <section className="acc-grid">
          {MODULES.map((m) => (
            <div key={m.id} className="panel acc-module">
              <div className="acc-module-head"><span className="acc-module-icon">{m.icon}</span><span className="acc-module-title">{m.title}</span></div>
              <div className="tk-subtitle">{m.description}</div>
            </div>
          ))}
        </section>
        <p className="muted-text"><Link to="/account" className="text-link">← В кабинет</Link></p>
      </div>
    </Shell>
  );
}
