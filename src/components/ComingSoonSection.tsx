import { ScrollReveal } from "./ScrollReveal";
import "./ComingSoonSection.css";

interface ComingSoonSectionProps {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  cta: string;
}

export function ComingSoonSection({ id, eyebrow, title, description, cta }: ComingSoonSectionProps) {
  const titleLines = title.split("\n");

  return (
    <section id={id} className="section coming-soon-section">
      <div className="container coming-soon-grid">
        <ScrollReveal>
          <span className="eyebrow">{eyebrow}</span>
          <h2>
            {titleLines.map((line, i) => (
              <span key={i} style={{ display: "block" }}>
                {line}
              </span>
            ))}
          </h2>
          <p>{description}</p>
          <button className="btn btn-disabled" disabled>
            {cta}
          </button>
        </ScrollReveal>

        <ScrollReveal className="coming-soon-visual" variant="scale">
          <div className="coming-soon-orbit-ring r1" />
          <div className="coming-soon-orbit-ring r2" />
          <div className="coming-soon-lock">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <rect x="5" y="11" width="14" height="9" rx="2" />
              <path d="M8 11V7a4 4 0 018 0v4" />
            </svg>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
