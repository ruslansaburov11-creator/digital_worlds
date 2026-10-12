# Manual end-to-end checks of Smart Reminders (real Chrome, Staging)

Not part of the automatic suite: they need `npm i playwright-core`, Google Chrome, the dev server (`npm run dev`) with the Staging
`.env.local`, a throw-away QA user with a signed-in session written to `public/__qa.json` (delete it afterwards), and the Staging
secrets in `supabase/.env`. Chrome runs with a normal profile: Chrome does not support Web Push in incognito mode.

- `push-e2e.mjs` — permission denied / default / granted / revoked, subscription, a REAL push from the deployed worker through
  Google's push service, the notification shown by the service worker, deep link, duplicate prevention, done habit, logout.
- `sw-update.mjs` — a new `public/sw.js` version takes over by itself.
- `roles.mjs` — account without entitlement and with a single module.
Run `push-e2e.mjs` last: its logout step revokes the QA session.

## Product card previews ("Посмотреть внутри")
- `capture-previews.mjs` — re-creates `public/previews/*.webp`: photographs the real app (dark theme) with a demo account on Staging
  (rich demo data, no personal data). Run it again whenever the look of the app changes. Needs `sharp` too.
- `preview-e2e.mjs` — hover / click / keyboard / touch at 320-430 px, CTA independence, lazy loading, weight, paused 3D
  (`SITE_URL=https://ruslanvale.com node preview-e2e.mjs` to run against production).

## Tester fixes, mobile, Telegram (2026-10)
- `password-e2e.mjs` — forgot / reset password (Staging). `tester-fixes-e2e.mjs` — task dates, one error = one message, finance donut.
- `mobile-e2e.mjs` — main actions at 320 / 375 / 390 / 430 px with touch events (88 checks). `overflow-audit.mjs` — no clipped / overflowing text on any screen.
- `today-320-stress.mjs` — repeated TODAY tap scenarios (`N=100 node today-320-stress.mjs`). Regression for the race between a background reload and the user's tap.
- `keyboard-e2e.mjs` — the bottom bar steps aside while a field is focused and never gets stuck hidden.
- `pwa-check.mjs` — installability; `telegram-e2e.mjs` — compatibility with a mocked `window.Telegram.WebApp`;
  `telegram-link-e2e.mjs` — `/tg`, no purchase UI inside Telegram, link / unlink (Staging; sets and removes a RANDOM throw-away bot token as a function secret).
- `prod-smoke.mjs` / `prod-funnel.mjs` — PRODUCTION, read-only apart from one throw-away account that is created and deleted (`prod-smoke`); needs Chrome's `--host-resolver-rules` if the local DNS cannot see `app.ruslanvale.com`.
All of them need `playwright-core`, Chrome, the dev server (with `VITE_SALES_ENABLED=true` for the Telegram purchase checks) and a QA session in `public/__qa.json`
(never commit or deploy it: it is git-ignored, delete it and rebuild before every release).
