import { useRef } from "react";
import { siteConfig } from "../data/siteConfig";
import { education, community } from "../data/futureProducts";
import type { FutureProduct } from "../data/futureProducts";
import { FutureIcon } from "./FutureIcon";
import { ScrollReveal } from "./ScrollReveal";
import { usePauseOffscreen } from "../hooks/usePauseOffscreen";
import "./ComingSoonSection.css";

function FutureCard({ item, wide = false }: { item: FutureProduct; wide?: boolean }) {
  return (
    <div className={`future-card${wide ? " wide" : ""}`}>
      <span className="future-icon">
        <FutureIcon type={item.icon} />
      </span>
      <div className="future-body">
        <h3>{item.title}</h3>
        <p>{item.description}</p>
      </div>
      <div className="future-foot">
        <span className="future-price">
          <span className="future-price-value">{item.price}</span>
          <span className="future-price-currency">
            {" "}₽{item.period}
          </span>
        </span>
        <span className="status-pill soon">Скоро</span>
      </div>
    </div>
  );
}

// Education (three directions) and Community are not launched yet: they are shown with their prices,
// status "Скоро" and no payment. Transparent panels, so the starfield shows through.
export function ComingSoon() {
  const ref = useRef<HTMLElement>(null);
  usePauseOffscreen(ref);

  return (
    <section ref={ref} className="section future-section">
      <div className="container">
        <div id="education" className="future-block">
          <ScrollReveal className="section-heading">
            <span className="eyebrow">{siteConfig.education.eyebrow}</span>
            <h2>{siteConfig.education.title}</h2>
            <p>{siteConfig.education.description}</p>
          </ScrollReveal>
          <div className="future-grid">
            {education.map((item) => (
              <ScrollReveal key={item.id} className="future-reveal">
                <FutureCard item={item} />
              </ScrollReveal>
            ))}
          </div>
        </div>

        <div id="community" className="future-block community-block">
          <ScrollReveal>
            <FutureCard item={community} wide />
          </ScrollReveal>
        </div>
      </div>
    </section>
  );
}
