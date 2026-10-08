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

- **`siteConfig.ts`** — name, nav labels, Telegram link, lead webhook URL, hero/about/telegram/community/education copy.
- **`products.ts`** — the Life Dashboard catalogue: six modules (HABITS, TASKS, TODAY, WEEK, FINANCE, ANALYTICS) plus the Full Life Dashboard set. Each has its own 3D scene (`visual`), a price and `live`. There are no external payment links: only a product with `live: true` (HABITS) can be bought, through our own checkout; the rest show their price and an inactive "Скоро в продаже" button (their backend catalogue entries are not synced yet).
- **`services.ts`** — the services list shown in the Services section.
- **`freeMaterials.ts`** — free materials served at `/free/:slug` (see below).

To put another module on sale: set `live: true` on it in `products.ts` (its `id` must equal the product slug in the database) and make sure the catalogue price in the database matches the price shown on the site — the server always charges the database price.

### Module 3D scenes

Each module has its own metaphor in `src/components/ProductVisual.tsx` / `.css`: HABITS (streak calendar + progress ring), TASKS (priority cards sorting TODO → DONE in depth), TODAY (volumetric date sheet, orbit, timeline), WEEK (seven solid day columns), FINANCE (income/expense boxes + balance beam), ANALYTICS (data layers merging), FULL (core with the six modules orbiting). They share one CSS-3D stage (perspective + `preserve-3d`, leaning with the card's pointer tilt) and animate transform/opacity only. Scenes pause when scrolled out of view (`usePauseOffscreen`), phones get a lighter version, and `prefers-reduced-motion` keeps a static pose. No extra WebGL canvases: the only WebGL on the site is the hero starfield.

## Structure

```
src/
  components/           UI sections (Hero, Products, Services, About, Telegram, Footer, ...)
  components/three/     React Three Fiber scene pieces (Starfield, HeroScene)
  pages/                HomePage and FreeResourcePage (plain pathname routing, no router lib)
  data/                 Editable content config (see above)
  lib/                  attribution (first-touch), claimMaterial, leads (save + webhook forward)
  hooks/                useMouseParallax, useScrollProgress, useReducedMotion, useResponsive, useLenis, useWebGLSupport, useTiltGlow
  styles/               Design tokens + global styles
```

The hero's character artwork (`public/images/character.png`) already contains its own halo ring and energy orb baked in — the WebGL layer only adds the surrounding starfield for extra depth and parallax. The 3D scene (`three.js` / `@react-three/fiber`) is code-split and lazy-loaded so it never blocks the initial page render, and automatically falls back to a static gradient when WebGL is unavailable. A separate lightweight CSS starfield (`GlobalStars`) keeps the cosmic atmosphere going on every section below the hero. All heavy motion respects `prefers-reduced-motion`.

Community and Education sections are intentionally "coming soon" — disabled CTA, no working links — ready to be built out later.

## Free materials (lead magnets)

`/free/:slug` (e.g. `/free/digital-map`) shows one free material. The person lands on the material they came for, taps **Получить бесплатно**, sees the material right on the page (a file link or web content) and gets a relevant next step below (Life Dashboard by default). No sign-up and no password.

**Add a new one:** append an entry to `freeMaterials` in `src/data/freeMaterials.ts` (`slug`, `title`, `shortDescription`, `description`, optional `cta`, `content`, optional `relatedProduct`). `content` is either `{ kind: "file", url, fileLabel, preview?: "pdf" }` (put the file in `public/materials/` and use `/materials/<name>.pdf` as the url — with `preview: "pdf"` the page shows Открыть / Скачать buttons and, on desktop browsers, an inline viewer) or `{ kind: "web", sections: [{ title, text }] }`. The page `/free/<slug>` exists immediately. "Next step" defaults to Life Dashboard → `/app` (login first if signed out, then back to `/app`). Digital Map is just one standalone entry, not the name of the library.

**Where it came from:** the existing first-touch attribution (`src/lib/attribution.ts`, called once in `App.tsx`) saves `utm_source`/`source`, `utm_campaign`/`campaign`, `utm_content`/`content` and `ref` from the link, e.g. `/free/digital-map?source=instagram&content=reel_12`.

**Later:** an email form or a private Supabase Storage file plugs into `claimMaterial` (`src/lib/claimMaterial.ts`) — the one place where a material is "received"; pages and data stay as they are. `saveLead` (`src/lib/leads.ts`, webhook in `siteConfig.leadWebhookUrl`) is kept ready for that email form. `vercel.json` rewrites all paths to `index.html` so `/free/...` works on a refresh.

## Account area, purchase and the HABITS module (MVP)

The site now has a small signed-in area next to the landing page (plain pathname routing, no router library):

| Path | What it does |
| --- | --- |
| `/login`, `/register` | e-mail + password through Supabase Auth (confirmation e-mail, password of at least 10 characters). `?next=buy:habit-tracker` continues the purchase after signing in |
| `/app` | cabinet: the six modules, the ones the user owns are open, HABITS shows the price and a Buy button, the others "Скоро" |
| `/app/habits` | the habit tracker: month grid, streaks, percent, add / edit / archive / restore |
| `/payment/success` | where the buyer returns after paying; it only waits for the server to confirm the order (`PAID`), it never unlocks anything itself |

How a purchase works: the Buy button calls the server (`commerce-api /checkout`) with the product slug only; the server creates the order at the catalogue price and returns a signed Prodamus link. Access appears only when Prodamus' signed notification reaches the server. Which products are sold this way is `live: true` in `src/data/products.ts` (the product `id` is the product slug in the database); every other product shows its price and an inactive "Скоро в продаже" button.

Configuration (public values only, never a secret / service_role key): copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. On Vercel set the same two variables in the project settings.

Statistics check: `node tests/habitStats.test.mjs` compares the TypeScript numbers with the original Google Apps Script code (`StatsService.gs`).

## Покупка: все 7 продуктов

- Все кнопки «Купить» вызывают `startPurchase(slug)` (`src/lib/purchase.ts`) → `commerce-api /checkout` → Prodamus. Ручных ссылок на оплату нет.
- Не вошли → `/register?next=buy:<slug>` → после входа покупка именно этого продукта продолжается сама.
- Цены на карточках и в кабинете читаются с сервера (`src/lib/catalog.ts`); значения в `src/data/products.ts` — только запасной вариант на случай недоступности сервера. В оплату цена с клиента не уходит.
- `/payment/success?order=<id>` сам доступ не выдаёт: опрашивает заказ каждые 3 секунды, пока подписанный webhook Prodamus не переведёт его в PAID, потом показывает купленный продукт и кнопку «Открыть Life Dashboard».
- Кабинет `/app`: купленные модули открыты (сейчас приложение есть только у «Привычек»), остальные — «Купить»; Full открывает все 6.

## Модули (все 6)

Экраны личного кабинета: `/app/habits`, `/app/tasks`, `/app/today`, `/app/week`, `/app/finance`, `/app/analytics`. Вход через `ModuleGate` (`src/components/ModuleGate.tsx`): без входа — на логин с возвратом в этот же модуль, без покупки — экран «Купить доступ».
Расчёты (`src/lib/*Stats.ts`) — чистые функции, перенесённые из старого приложения; их проверяют `tests/*.test.mjs`, которые запускают оригинальные `.gs` и новый код на одних и тех же данных (запуск: `node tests/taskStats.test.mjs` и т.д.).
Запросы к базе делятся на страницы по 1000 строк (`pageAll` в `src/lib/tasksApi.ts`): у API Supabase лимит 1000 строк на запрос.
