import { siteConfig } from "../data/siteConfig";
import { services } from "../data/services";
import { ServiceVisual } from "./ServiceVisual";
import { ScrollReveal } from "./ScrollReveal";
import { useTiltGlow } from "../hooks/useTiltGlow";
import type { Service } from "../data/services";
import "./Services.css";

function ServiceCard({ service }: { service: Service }) {
  const { ref, onPointerMove, onPointerLeave } = useTiltGlow<HTMLDivElement>();

  return (
    <ScrollReveal className="service-card-reveal">
      <div ref={ref} className="service-card" onPointerMove={onPointerMove} onPointerLeave={onPointerLeave}>
        <ServiceVisual type={service.visual} />
        <div className="service-card-body">
          <h3>{service.title}</h3>
          <p>{service.shortDescription}</p>
        </div>
        <div className="service-footer">
          <span className="status-pill available">{service.status}</span>
          <a href={siteConfig.telegramUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost">
            {service.cta} →
          </a>
        </div>
      </div>
    </ScrollReveal>
  );
}

export function Services() {
  return (
    <section id="services" className="section services-section">
      <div className="container">
        <ScrollReveal className="section-heading">
          <span className="eyebrow">{siteConfig.services.eyebrow}</span>
          <h2>{siteConfig.services.title}</h2>
          <p>{siteConfig.services.description}</p>
        </ScrollReveal>

        <div className="services-grid">
          {services.map((service) => (
            <ServiceCard key={service.id} service={service} />
          ))}
        </div>
      </div>
    </section>
  );
}
