# Digital Creator — Personal Brand Site

React + TypeScript + Vite site with a React Three Fiber hero scene, Framer Motion animation, and Lenis smooth scroll. Black / white / violet cosmic premium aesthetic.

## Run locally

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Where to edit content

Everything editable lives in `src/data/`:

- **`siteConfig.ts`** — name, nav labels, Telegram link, hero/about/telegram/community/education copy.
- **`products.ts`** — the 5 digital products: title, description, price, and `paymentUrl` (currently `PASTE_PAYMENT_LINK_HERE` placeholders — replace with real checkout links).
- **`services.ts`** — the services list shown in the Services section.

Replace `siteConfig.telegramUrl` and each product's `paymentUrl` before launch — they're intentionally left as obvious placeholders.

## Structure

```
src/
  components/       UI sections (Hero, Products, Services, About, Telegram, Footer, ...)
  components/three/ React Three Fiber scene pieces (Starfield, EnergyOrb, HeroScene, OrbAccent)
  data/             Editable content config (see above)
  hooks/            useMouseParallax, useScrollProgress, useReducedMotion, useResponsive, useLenis, useWebGLSupport
  styles/           Design tokens + global styles
```

The hero's character artwork (`public/images/character.png`) already contains its own halo ring and energy orb baked in — the WebGL layer only adds the surrounding starfield for extra depth and parallax. The 3D scene (`three.js` / `@react-three/fiber`) is code-split and lazy-loaded so it never blocks the initial page render, and automatically falls back to a static gradient when WebGL is unavailable. All heavy motion respects `prefers-reduced-motion`.

Community and Education sections are intentionally "coming soon" — disabled CTA, no working links — ready to be built out later.
