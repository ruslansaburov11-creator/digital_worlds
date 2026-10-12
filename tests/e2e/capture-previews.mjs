// Photographs the REAL Life Dashboard (dark theme, demo account on Staging) into the optimized preview assets of the marketing cards.
// Usage (see tests/e2e/README.md): dev server running, a demo user's session in public/__qa.json (delete it afterwards), Chrome,
// `npm i playwright-core sharp` somewhere; run: node capture-previews.mjs
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const OUT = process.env.OUT || '/Users/797RUS/WebSite/public/previews';
const ORIGIN = 'http://app.localhost:5173';
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
mkdirSync(OUT, { recursive: true });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1200,2100', '--remote-debugging-port=9337', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-cap-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9337');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 1900, deviceScaleFactor: 2, mobile: false });
// a believable time of day for the greeting ("Доброе утро"), same calendar day so every relative date stays right
await page.addInitScript(() => {
  const Real = Date; const off = new Real().setHours(10, 30, 0, 0) - Real.now();
  class Fake extends Real { constructor(...a) { if (a.length === 0) super(Real.now() + off); else super(...a); } static now() { return Real.now() + off; } }
  // eslint-disable-next-line no-global-assign
  window.Date = Fake;
});
await page.goto(ORIGIN + '/favicon.svg');
await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('ht_theme', 'dark'); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); }, [qa.key, qa.value]);

// route, selector whose top starts the card crop, vertical offset
// crop width: the screens that read better closer (a table, a list) are cropped tighter; week and analytics need the full width (7 days, 3 KPIs)
const MODULES = [
  ['habits', '/habits', '.grid-panel', -4, 800],
  ['tasks', '/tasks', '.tk-toolbar-panel', -4, 800],
  ['today', '/today', '.td-header-panel', -4, 800],
  ['week', '/week', '.wk-header-panel', -4, 1044],
  ['finance', '/finance', '.fn-header-panel', -4, 800],
  ['analytics', '/analytics', '.an-period-panel', -4, 1044],
];
const CARD = { x: 28, w: 1044, h: 522 };          // 2:1 crop of the content (the app content column is 1044 px wide at 1100)
const FULL = { x: 0, y: 0, w: 1100, h: 550 };       // 2:1 with the header and the 6-module navigation

const webp = async (buf, name, width) => sharp(buf).resize({ width }).webp({ quality: 78, effort: 6 }).toFile(path.join(OUT, name));
for (const [id, route, sel, dy, cw] of MODULES) {
  await page.goto(ORIGIN + route);
  await page.waitForSelector(sel, { timeout: 25000 });
  await page.addStyleTag({ content: '.app-foot, .toast-container { display: none !important; }' });
  await page.waitForTimeout(2200);                  // charts finish animating
  const top = await page.evaluate((s) => document.querySelector(s).getBoundingClientRect().top + window.scrollY, sel);
  const card = await page.screenshot({ clip: { x: CARD.x, y: Math.max(0, top + dy), width: cw, height: cw / 2 }, type: 'png' });
  await webp(card, `${id}-card.webp`, 1000); await webp(card, `${id}-card-600.webp`, 600);
  const full = await page.screenshot({ clip: { x: FULL.x, y: FULL.y, width: FULL.w, height: FULL.h }, type: 'png' });
  await webp(full, `${id}-full.webp`, 1200); await webp(full, `${id}-full-700.webp`, 700);
  console.log('captured', id);
}
await browser.close().catch(() => {}); chrome.kill();
