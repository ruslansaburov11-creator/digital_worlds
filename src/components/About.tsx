import { siteConfig } from "../data/siteConfig";
import { ScrollReveal } from "./ScrollReveal";
import "./About.css";

export function About() {
  return (
    <section id="about" className="section about-section">
      <div className="container">
        <ScrollReveal className="about-content">
          <span className="eyebrow">{siteConfig.about.eyebrow}</span>
          <h2>{siteConfig.about.title}</h2>
          <span className="about-handle">{siteConfig.handle}</span>
          <p>{siteConfig.about.description}</p>
          <a href="/free/digital-map" className="btn btn-primary">
            Получить Digital Map →
          </a>
        </ScrollReveal>
      </div>
    </section>
  );
}
