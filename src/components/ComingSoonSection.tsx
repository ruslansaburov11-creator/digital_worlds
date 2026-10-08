import { siteConfig } from "../data/siteConfig";
import { ScrollReveal } from "./ScrollReveal";
import "./ComingSoonSection.css";

const items = [
  { id: "community", ...siteConfig.community },
  { id: "education", ...siteConfig.education },
];

// Community and Education are not launched yet: two compact cards in one section,
// so they do not take a whole screen each. The ids keep the #community / #education nav anchors working.
export function ComingSoon() {
  return (
    <section className="section soon-section">
      <div className="container soon-grid">
        {items.map((item) => (
          <ScrollReveal key={item.id}>
            <div id={item.id} className="soon-card">
              <span className="soon-lock" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <rect x="5" y="11" width="14" height="9" rx="2" />
                  <path d="M8 11V7a4 4 0 018 0v4" />
                </svg>
              </span>
              <div className="soon-body">
                <span className="eyebrow">{item.eyebrow}</span>
                <h3>
                  {item.title.split("\n").map((line, i) => (
                    <span key={i} className="soon-title-line">
                      {line}
                    </span>
                  ))}
                </h3>
                <p>{item.description}</p>
              </div>
              <span className="status-pill soon">{item.cta}</span>
            </div>
          </ScrollReveal>
        ))}
      </div>
    </section>
  );
}
