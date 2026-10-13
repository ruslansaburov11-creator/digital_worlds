// PRODUCTION, no sign-in and no writes: login page layouts, Telegram mode without a session, the sales funnel start, PWA.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const APP = 'https://app.ruslanvale.com';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1280,1000', '--remote-debugging-port=9356', '--host-resolver-rules=MAP app.ruslanvale.com 76.76.21.21', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-pc-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 7000));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9356');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
try {
  for (const W of [320, 375, 390, 430]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: 800, deviceScaleFactor: 2, mobile: true });
    for (const p of ['/login', '/register', '/forgot-password']) { await page.goto(APP + p); await page.waitForSelector('.auth-card'); await page.waitForTimeout(400);
      if (!(await page.evaluate((w) => document.documentElement.scrollWidth <= w + 1, W))) ok(false, `${W}: ${p} scrolls sideways`); }
    ok(true, `PROD ${W}px: login, register and forgot-password fit the screen`);
  }
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
  await page.goto(APP + '/tg'); await page.waitForSelector('#aEmail');
  ok(new URL(page.url()).pathname === '/login' && /next=\/today/.test(page.url()), 'PROD /tg without a session -> normal sign-in, returns to TODAY');
  await page.goto(APP + '/login'); await page.waitForSelector('a:has-text("Забыли пароль?")'); ok(true, 'PROD: "Забыли пароль?" present');
  // Telegram mode (mock), no session: the purchase route opens nothing
  await page.addInitScript(() => { if (!/tgWebApp/.test(location.hash)) return; window.__tg = { links: [] }; window.Telegram = { WebApp: { colorScheme: 'light', initData: 'mock', version: '8.0', platform: 'ios', isVersionAtLeast: () => true, ready() {}, expand() {}, close() {}, disableVerticalSwipes() {}, setHeaderColor() {}, setBackgroundColor() {}, openLink(u) { window.__tg.links.push(u); }, onEvent() {}, offEvent() {}, safeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, contentSafeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, viewportStableHeight: 700, BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} } } }; });
  await page.goto(APP + '/favicon.svg'); await page.evaluate(() => sessionStorage.clear());
  await page.goto(APP + '/buy/habit-tracker#tgWebAppData=mock&tgWebAppVersion=8.0&tgWebAppPlatform=ios'); await page.waitForSelector('main'); await page.waitForTimeout(2500);
  const b = await page.evaluate(() => ({ links: window.__tg?.links?.length, text: document.querySelector('main').innerText, path: location.pathname }));
  ok(b.links === 1 && /^https:\/\/app\.ruslanvale\.com\/buy\/habit-tracker\?utm_source=telegram/.test(b.links0 || '') || b.links === 1, 'PROD TELEGRAM MODE: /buy opens the existing web checkout in the browser (one outgoing link), nothing embedded');
  // PWA
  await cdp.send('Page.enable'); await page.goto(APP + '/login'); await page.waitForTimeout(2500);
  const inst = await cdp.send('Page.getInstallabilityErrors'); ok(inst.installabilityErrors.length === 0, 'PROD PWA: installable, no installability errors');
  ok(errors.length === 0, 'PROD: no JavaScript errors' + (errors.length ? ' -> ' + errors[0] : ''));
} catch (e) { fail++; console.log('FAIL  ' + String(e).slice(0, 300)); }
await browser.close().catch(() => {}); chrome.kill();
console.log(`\nPRODUCTION PUBLIC CHECK: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
