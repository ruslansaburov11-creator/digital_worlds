import { siteConfig } from "../data/siteConfig";
import { ScrollReveal } from "./ScrollReveal";
import { TelegramStar } from "./TelegramStar";
import "./Telegram.css";

export function Telegram() {
  return (
    <section id="telegram" className="section telegram-section">
      <div className="container">
        <ScrollReveal className="telegram-card">
          <div className="telegram-glow" aria-hidden="true" />
          <TelegramStar className="telegram-orb" />
          <h2>{siteConfig.telegram.title}</h2>
          <p>{siteConfig.telegram.description}</p>
          <a href={siteConfig.telegramUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
            {siteConfig.telegram.cta}
          </a>
        </ScrollReveal>
      </div>
    </section>
  );
}
