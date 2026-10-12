import { siteConfig } from "../data/siteConfig";
import { homeAnchor } from "../lib/links";
import "./Footer.css";

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-top">
          <a href={homeAnchor("#top")} className="footer-logo">
            {siteConfig.name}
          </a>

          <nav className="footer-nav">
            {siteConfig.nav.map((item) => (
              <a key={item.href} href={homeAnchor(item.href)}>
                {item.label}
              </a>
            ))}
          </nav>

          <a
            href={siteConfig.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="footer-social"
          >
            Telegram
          </a>
        </div>

        <nav className="footer-legal" aria-label="Документы">
          <a href="/legal/offer">Публичная оферта</a>
          <a href="/legal/privacy">Политика конфиденциальности</a>
          <a href="/legal/consent">Согласие на обработку персональных данных</a>
        </nav>

        <div className="footer-bottom">
          <span>
            © {year} {siteConfig.name}. Все права защищены.
          </span>
          <span className="footer-tagline">{siteConfig.footer.tagline}</span>
        </div>
      </div>
    </footer>
  );
}
