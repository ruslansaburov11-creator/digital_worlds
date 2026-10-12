import { useEffect } from "react";
import { LEGAL_DOCS, type LegalSlug } from "../legal/documents";
import { LEGAL_DATE_LABEL } from "../legal/operator";
import "./LegalPage.css";

const ORDER: LegalSlug[] = ["offer", "privacy", "consent"];
const SHORT: Record<LegalSlug, string> = { offer: "Публичная оферта", privacy: "Политика конфиденциальности", consent: "Согласие на обработку данных" };

export function LegalPage({ slug }: { slug: LegalSlug }) {
  const doc = LEGAL_DOCS[slug];
  useEffect(() => {
    document.title = `${doc.title} — Ruslan Vale`;
    window.scrollTo(0, 0);
  }, [doc.title]);
  return (
    <div className="legal-page">
      <header className="legal-top">
        <a href="/" className="legal-brand">RUSLAN VALE</a>
        <a href="/">← На главную</a>
      </header>
      <main className="legal-doc">
        <h1>{doc.title}</h1>
        <p className="legal-meta">Редакция от {LEGAL_DATE_LABEL}</p>
        {doc.intro}
        {doc.sections.map((s) => (
          <section key={s.title}>
            <h2>{s.title}</h2>
            {s.body}
          </section>
        ))}
        <nav className="legal-switch" aria-label="Другие документы">
          {ORDER.filter((k) => k !== slug).map((k) => <a key={k} href={`/legal/${k}`}>{SHORT[k]}</a>)}
        </nav>
      </main>
    </div>
  );
}
