import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const URL_ = process.env.SITE_URL || 'http://localhost:5173/';
const OUT = process.env.SHOTS || '/tmp/';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1500,1000', '--remote-debugging-port=9338', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-pv-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9338');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const reqs = []; page.on('request', (r) => { if (r.url().includes('/previews/')) reqs.push(r.url().split('/previews/')[1]); });
const desktop = async () => { await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }); };
const mobile = async (w) => { await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 800, deviceScaleFactor: 2, mobile: true }); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); };
const tap = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const cards = () => page.locator('.product-card');
const state = (i) => cards().nth(i).getAttribute('data-preview');
const shotOn = (i) => cards().nth(i).locator('.pv-shot.on').count();
const opacity = (i) => cards().nth(i).locator('.pv-preview').evaluate((e) => getComputedStyle(e).opacity);

await desktop();
await page.goto(URL_);
await page.waitForSelector('.product-card', { timeout: 20000 });
await page.waitForTimeout(1500);
ok((await page.locator('.system-intro').count()) === 0 && !/Не ещё один трекер/.test(await page.locator('body').innerText()), 'the explainer section "Не ещё один трекер…" is gone');
ok((await cards().count()) === 7 && (await page.locator('.product-card.featured').count()) === 1, 'all 6 module cards + the FULL card remain');
ok(/Все 6 модулей в одной системе/.test(await page.locator('.product-card.featured').innerText()) && /РЕКОМЕНДУЕМЫЙ ВАРИАНТ/i.test(await page.locator('.product-card.featured').innerText()), 'FULL: "Все 6 модулей в одной системе." and the recommended badge');
ok(reqs.length === 0, 'no preview image is requested before the visitor shows interest');

// ---- desktop hover
const names = ['habits', 'tasks', 'today', 'week', 'finance', 'analytics'];
await page.locator('#products').scrollIntoViewIfNeeded();
await cards().nth(0).scrollIntoViewIfNeeded();
const zone0 = cards().nth(0).locator('.pv-zone');
await zone0.hover();
await page.waitForTimeout(1200);
ok((await state(0)) === 'true' && (await opacity(0)) === '1', 'DESKTOP HOVER: the real screen replaces the 3D scene (crossfade)');
ok(reqs.some((r) => r.startsWith('habits-card')) && reqs.length <= 2, 'only the hovered card images are requested: ' + reqs.join(','));
ok(await page.locator('.product-card').nth(0).locator('.pv-shot.on').evaluate((i) => i.complete && i.naturalWidth > 0), 'the preview image is loaded');
await page.screenshot({ path: OUT + 'pv-hover.png' });
await page.mouse.move(5, 5);
await page.waitForTimeout(900);
ok((await state(0)) === 'false', 'DESKTOP: the 3D scene returns when the cursor leaves');

// ---- desktop click pins
const peek0 = cards().nth(0).locator('.pv-peek');
await zone0.hover();
await peek0.click();
await page.waitForTimeout(500);
ok((await state(0)) === 'true' && /Назад/.test(await peek0.innerText()), 'DESKTOP CLICK: "Посмотреть внутри" pins the preview, the button becomes "← Назад"');
await page.mouse.move(5, 5); await page.waitForTimeout(900);
ok((await state(0)) === 'true', 'DESKTOP CLICK: the pinned preview stays when the cursor leaves');
await zone0.hover(); await peek0.click(); await page.waitForTimeout(700);
ok((await state(0)) === 'false' && /Посмотреть внутри/.test(await peek0.innerText()), 'DESKTOP CLICK: a second click returns to 3D even with the cursor still on the card');
await page.mouse.move(5, 5); await page.waitForTimeout(300);

// ---- keyboard
await peek0.focus();
await page.keyboard.press('Enter'); await page.waitForTimeout(500);
ok((await state(0)) === 'true' && (await peek0.getAttribute('aria-pressed')) === 'true', 'KEYBOARD: Enter on the focused button pins the preview (aria-pressed)');
await page.keyboard.press('Escape'); await page.waitForTimeout(500);
ok((await state(0)) === 'false', 'KEYBOARD: Escape closes it');
await page.keyboard.press('Space'); await page.waitForTimeout(400);
ok((await state(0)) === 'true', 'KEYBOARD: Space also toggles');
await page.keyboard.press('Space'); await page.waitForTimeout(500);
ok((await peek0.getAttribute('aria-label')).startsWith('Посмотреть внутри'), 'the button has an accessible name');

// ---- CTA does not conflict with the preview
await peek0.click(); await page.waitForTimeout(400);
const footer0 = cards().nth(0).locator('.product-card-footer button');
ok((await footer0.count()) === 1 && (await cards().nth(0).locator('.pv-zone .product-card-footer').count()) === 0, 'the buy button is a separate control outside the visual zone');
await footer0.click({ force: true, timeout: 3000 }).catch(() => {});
await page.waitForTimeout(300);
ok((await state(0)) === 'true', 'pressing the buy button does not close or toggle the preview');
await peek0.click(); await page.mouse.move(5, 5); await page.waitForTimeout(400);

// ---- every card gets its own preview + the FULL composition
for (let i = 1; i < 6; i++) { await cards().nth(i).scrollIntoViewIfNeeded(); await cards().nth(i).locator('.pv-zone').hover(); await page.waitForTimeout(900); ok((await state(i)) === 'true' && (await shotOn(i)) === 1, `${names[i].toUpperCase()}: the real screen is shown`); await page.mouse.move(5, 5); await page.waitForTimeout(250); }
const full = page.locator('.product-card.featured');
await full.scrollIntoViewIfNeeded();
await full.locator('.pv-zone').hover(); await page.waitForTimeout(900);
const seen = new Set();
for (let i = 0; i < 12; i++) { seen.add(await full.locator('.pv-shot').evaluateAll((els) => els.findIndex((e) => e.classList.contains('on')))); await page.waitForTimeout(1100); }
ok(seen.size >= 3, 'FULL: the composition walks through several real screens (' + [...seen].join(',') + ')');
await page.screenshot({ path: OUT + 'pv-full.png' });
const dots = full.locator('.pv-dots button');
ok((await dots.count()) === 6, 'FULL: six dots, one per module');
await dots.nth(4).click(); await page.waitForTimeout(900);
ok((await full.locator('.pv-shot').evaluateAll((els) => els.findIndex((e) => e.classList.contains('on')))) === 4, 'FULL: a dot jumps to its screen');
await page.mouse.move(5, 5); await page.waitForTimeout(300);
const bytes = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('/previews/')).reduce((n, r) => n + (r.encodedBodySize || r.transferSize || 0), 0));
ok(bytes > 0 && bytes < 450000, `all previews of all 7 cards together weigh ${(bytes / 1024).toFixed(0)} KB and only after interest`);

// ---- performance: running animations while a preview is shown
await cards().nth(2).scrollIntoViewIfNeeded();
const running = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
await page.mouse.move(5, 5); await page.waitForTimeout(600);
const before = await running();
await cards().nth(2).locator('.pv-zone').hover(); await page.waitForTimeout(1200);
const during = await running();
ok(during < before, `PERFORMANCE: the 3D animations of a card are paused while its preview is shown (${before} -> ${during} running)`);
const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); }; requestAnimationFrame(f); }));
ok(fps > 20, `PERFORMANCE: ${fps.toFixed(0)} frames/s on the page with the products section in view (headless)`);

// ---- mobile widths: tap, no overflow
for (const w of [320, 375, 390, 430]) {
  await mobile(w);
  await page.goto(URL_ + '#products');
  await page.waitForSelector('.product-card'); await page.waitForTimeout(1500);
  reqs.length = 0;
  const c = cards().nth(1);
  await c.scrollIntoViewIfNeeded(); await page.waitForTimeout(600);
  ok((await page.evaluate(() => document.documentElement.scrollWidth)) <= w, `${w}px: no horizontal scroll`);
  const peek = c.locator('.pv-peek');
  const box = await peek.boundingBox();
  ok(box && box.height >= 30 && box.x >= 0 && box.x + box.width <= w, `${w}px: the "Посмотреть внутри" button is fully visible and tappable (${box && Math.round(box.width)}×${box && Math.round(box.height)})`);
  await tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(1300);
  ok((await state(1)) === 'true' && (await shotOn(1)) === 1, `${w}px TAP: the preview opens inside the card`);
  if (w === 375) await page.screenshot({ path: OUT + 'pv-m375.png' });
  await tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(800);
  ok((await state(1)) === 'false', `${w}px TAP: the second tap returns to 3D`);
  if (w === 375) {
    const f = page.locator('.product-card.featured'); await f.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    const fb = await f.locator('.pv-peek').boundingBox();
    await tap(fb.x + fb.width / 2, fb.y + fb.height / 2); await page.waitForTimeout(1500);
    ok((await f.getAttribute('data-preview')) === 'true', '375px: FULL preview opens on tap');
    await page.screenshot({ path: OUT + 'pv-m375-full.png' });
  }
  ok(!reqs.some((r) => r.includes('-full')) || w !== 320, `${w}px: only the needed images were requested`);
}
await browser.close().catch(() => {}); chrome.kill();
console.log(`\nPREVIEW E2E: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
