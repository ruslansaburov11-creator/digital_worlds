import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { siteConfig } from "../data/siteConfig";
import { appUrl } from "../lib/surface";
import { hasSignedInHint } from "../lib/signedHint";
import { homeAnchor } from "../lib/links";
import "./Navbar.css";

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // a hint left by the app (shared cookie): "Кабинет" for someone who already signed in there, "Войти" otherwise
  const [inApp] = useState(hasSignedInHint);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <motion.header
      className={`navbar ${scrolled ? "navbar-scrolled" : ""}`}
      initial={{ y: -40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
    >
      <div className="navbar-inner">
        <div className="navbar-brand">
          <a href={homeAnchor("#top")} className="navbar-logo">
            {siteConfig.name}
          </a>
          <a
            href={siteConfig.telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="navbar-handle"
          >
            {siteConfig.handle}
          </a>
        </div>

        <nav className="navbar-links">
          {siteConfig.nav.map((item) => (
            <a key={item.href} href={homeAnchor(item.href)}>
              {item.label}
            </a>
          ))}
        </nav>

        <a href={appUrl(inApp ? "/" : "/login")} className="navbar-account">
          {inApp ? "Кабинет" : "Войти"}
        </a>

        <a href={siteConfig.telegramUrl} target="_blank" rel="noopener noreferrer" className="btn navbar-cta">
          Обсудить проект
        </a>

        <button
          className={`navbar-burger ${menuOpen ? "open" : ""}`}
          aria-label="Toggle menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
        >
          <span />
          <span />
        </button>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            className="navbar-mobile-menu"
            initial={{ opacity: 0, clipPath: "circle(0% at 100% 0%)" }}
            animate={{ opacity: 1, clipPath: "circle(150% at 100% 0%)" }}
            exit={{ opacity: 0, clipPath: "circle(0% at 100% 0%)" }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <nav>
              {siteConfig.nav.map((item, i) => (
                <motion.a
                  key={item.href}
                  href={homeAnchor(item.href)}
                  onClick={() => setMenuOpen(false)}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + i * 0.06, duration: 0.5, ease: "easeOut" }}
                >
                  {item.label}
                </motion.a>
              ))}
              <motion.a
                href={siteConfig.telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                onClick={() => setMenuOpen(false)}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.15 + siteConfig.nav.length * 0.06, duration: 0.5 }}
              >
                Обсудить проект
              </motion.a>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.header>
  );
}
