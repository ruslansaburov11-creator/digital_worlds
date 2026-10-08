import { lazy, Suspense, useRef } from "react";
import { motion } from "framer-motion";
import { siteConfig } from "../data/siteConfig";
import { useMouseParallax } from "../hooks/useMouseParallax";
import { useScrollProgress } from "../hooks/useScrollProgress";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { useResponsive } from "../hooks/useResponsive";
import { usePauseOffscreen } from "../hooks/usePauseOffscreen";
import { HeroEnergy } from "./HeroEnergy";
import "./Hero.css";

// The three.js/R3F scene is heavy — split it into its own chunk so it loads
// after the critical hero content (text, character image) is already visible.
const HeroScene = lazy(() => import("./three/HeroScene").then((m) => ({ default: m.HeroScene })));

const textReveal = {
  hidden: { opacity: 0, y: 24 },
  show: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: 0.5 + i * 0.09, duration: 0.8, ease: [0.16, 1, 0.3, 1] as const },
  }),
};

export function Hero() {
  const reducedMotion = useReducedMotion();
  const { isMobile } = useResponsive();
  const parallax = useMouseParallax(!reducedMotion && !isMobile);
  const scrollProgress = useScrollProgress(700);
  const heroRef = useRef<HTMLElement>(null);
  usePauseOffscreen(heroRef);

  return (
    <section id="top" className="hero" ref={heroRef}>
      <div className="hero-scene-layer">
        <Suspense fallback={null}>
          <HeroScene
            parallax={parallax}
            scrollProgress={scrollProgress}
            reducedMotion={reducedMotion}
            isMobile={isMobile}
          />
        </Suspense>
      </div>

      <div className="hero-nebula" aria-hidden="true" />

      <div className="hero-character-wrap">
        <motion.div
          className="hero-character-inner"
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        >
          <img
            src="/images/character-hero.webp"
            alt=""
            aria-hidden="true"
            className="hero-character-image"
          />
          <div className="hero-orb-glow" aria-hidden="true" />
          <div className="hero-art-layer" aria-hidden="true">
            <div className="hero-art">
              <HeroEnergy />
            </div>
          </div>
        </motion.div>
      </div>

      <div className="container hero-content">
        <div className="hero-text">
          <motion.p
            className="eyebrow"
            custom={0}
            variants={textReveal}
            initial="hidden"
            animate="show"
          >
            {siteConfig.hero.eyebrow}
          </motion.p>

          <h1 className="hero-title">
            {siteConfig.hero.titleLines.map((line, i) => (
              <motion.span
                key={line}
                className="hero-title-line"
                custom={i + 1}
                variants={textReveal}
                initial="hidden"
                animate="show"
              >
                {line}
              </motion.span>
            ))}
          </h1>

          <motion.p
            className="hero-description"
            custom={siteConfig.hero.titleLines.length + 1}
            variants={textReveal}
            initial="hidden"
            animate="show"
          >
            {siteConfig.hero.description}
          </motion.p>

          <motion.a
            href="#products"
            className="hero-anchor"
            custom={siteConfig.hero.titleLines.length + 1.5}
            variants={textReveal}
            initial="hidden"
            animate="show"
          >
            {siteConfig.hero.anchor}
          </motion.a>

          <motion.div
            className="hero-ctas"
            custom={siteConfig.hero.titleLines.length + 2}
            variants={textReveal}
            initial="hidden"
            animate="show"
          >
            <a href={siteConfig.hero.primaryCta.href} className="btn btn-primary">
              {siteConfig.hero.primaryCta.label}
            </a>
            <a href={siteConfig.hero.secondaryCta.href} className="btn">
              {siteConfig.hero.secondaryCta.label}
            </a>
            <a href={siteConfig.hero.tertiaryCta.href} className="btn btn-ghost">
              {siteConfig.hero.tertiaryCta.label}
            </a>
          </motion.div>
        </div>
      </div>

      <motion.div
        className="hero-scroll-cue"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.6, duration: 1 }}
      >
        <span />
      </motion.div>
    </section>
  );
}
