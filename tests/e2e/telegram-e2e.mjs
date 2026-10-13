// Telegram Mini App compatibility, with a MOCK of window.Telegram.WebApp (no real Telegram needed): the same app adapts to the
// Telegram window, keeps the normal Supabase session, never starts a purchase inside Telegram, and does nothing outside Telegram.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
const ORIGIN = 'http://app.localhost:5173';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1000,900', '--remote-debugging-port=9345', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-tg-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9345');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const tgRequests = []; page.on('request', (r) => { if (/telegram\.org/.test(r.url())) tgRequests.push(r.url()); });
await page.goto(ORIGIN + '/favicon.svg');
await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.removeItem('ht_theme'); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); sessionStorage.clear(); }, [qa.key, qa.value]);

// ---- OUTSIDE Telegram: nothing changes
await page.goto(ORIGIN + '/habits'); await page.waitForSelector('.habit-grid'); await page.waitForTimeout(800);
ok(!(await page.evaluate(() => document.documentElement.classList.contains('in-telegram'))) && tgRequests.length === 0, 'OUTSIDE TELEGRAM: no Telegram class, the Telegram script is never loaded');
ok((await page.locator('.mobile-tabs').count()) === 1, 'OUTSIDE TELEGRAM: the normal app');

// ---- INSIDE Telegram (mock injected before the page runs)
await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem('ht_theme'); });
await page.addInitScript(() => {
  const calls = { ready: 0, expand: 0, swipes: 0, links: [], back: { show: 0, hide: 0, handlers: [] }, header: [], bg: [] };
  window.__tg = calls;
  window.Telegram = { WebApp: {
    colorScheme: 'dark', isVersionAtLeast: () => true, initData: 'mock', version: '8.0', platform: 'android',
    ready() { calls.ready++; }, expand() { calls.expand++; }, close() {}, disableVerticalSwipes() { calls.swipes++; },
    setHeaderColor(c) { calls.header.push(c); }, setBackgroundColor(c) { calls.bg.push(c); },
    openLink(u) { calls.links.push(u); },
    onEvent() {}, offEvent() {},
    safeAreaInset: { top: 24, bottom: 16, left: 0, right: 0 }, contentSafeAreaInset: { top: 44, bottom: 0, left: 0, right: 0 }, viewportStableHeight: 700,
    BackButton: { show() { calls.back.show++; }, hide() { calls.back.hide++; }, onClick(cb) { calls.back.handlers.push(cb); }, offClick(cb) { const i = calls.back.handlers.indexOf(cb); if (i >= 0) calls.back.handlers.splice(i, 1); } },
  } };
});
await page.goto(ORIGIN + '/favicon.svg');   // a different document: a hash-only change would not reload the page
await page.goto(ORIGIN + '/habits#tgWebAppData=mock&tgWebAppVersion=8.0&tgWebAppPlatform=android');
await page.waitForSelector('.habit-grid'); await page.waitForTimeout(1200);
const st = await page.evaluate(() => ({ cls: document.documentElement.classList.contains('in-telegram'), c: window.__tg, safeTop: document.documentElement.style.getPropertyValue('--tg-safe-top'), theme: document.documentElement.getAttribute('data-theme'), padTop: parseFloat(getComputedStyle(document.querySelector('.app-header')).paddingTop) }));
ok(st.cls && st.c.ready === 1 && st.c.expand === 1 && st.c.swipes === 1, 'INSIDE TELEGRAM: ready(), expand() and vertical-swipe protection are called once');
ok(st.safeTop === '68px' && st.padTop >= 68, `SAFE AREA: Telegram's top inset (68px) is applied to the header (padding ${st.padTop}px)`);
ok(st.theme === 'dark' && st.c.header.includes('#0D0915'), 'THEME: first visit follows the Telegram dark scheme and colours the Telegram header');
ok(st.c.back.hide >= 1 && st.c.back.show === 0, 'BACK BUTTON: hidden on a top-level screen');
// inner screen: back button appears and works
await page.locator('a[aria-label="Аккаунт"], a.icon-btn[href="/account"]').first().click(); await page.waitForSelector('.nc-panel'); await page.waitForTimeout(500);
const b2 = await page.evaluate(() => ({ show: window.__tg.back.show, handlers: window.__tg.back.handlers.length }));
ok(b2.show >= 1 && b2.handlers === 1, 'BACK BUTTON: shown on the account screen');
await page.evaluate(() => window.__tg.back.handlers[0]()); await page.waitForTimeout(700);
ok(new URL(page.url()).pathname === '/habits', 'BACK BUTTON: a tap goes back inside the app');
// external links leave through Telegram
await page.evaluate(() => { const a = document.createElement('a'); a.href = 'https://ruslanvale.com/legal/offer'; a.id = 'extlink'; a.textContent = 'x'; a.style.cssText = 'position:fixed;top:100px;left:10px;z-index:9999;background:#fff'; document.body.appendChild(a); });
await page.locator('#extlink').click(); await page.waitForTimeout(400);
const links = await page.evaluate(() => window.__tg.links);
ok(links.length === 1 && links[0] === 'https://ruslanvale.com/legal/offer' && new URL(page.url()).hostname.startsWith('app.'), 'EXTERNAL LINKS: open through Telegram (openLink), the Mini App stays where it is');
// session: still the normal Supabase session
ok((await page.locator('.habit-grid').count()) === 1, 'AUTH: the normal Supabase session works inside Telegram (no Telegram identity involved)');
// notifications explain themselves
await page.goto(ORIGIN + '/favicon.svg'); await page.goto(ORIGIN + '/account#tgWebAppData=mock&tgWebAppVersion=8.0&tgWebAppPlatform=android'); await page.waitForSelector('.nc-panel');
ok(/Внутри Telegram push-уведомления недоступны/.test(await page.locator('.nc-panel').innerText()), 'NOTIFICATIONS: inside Telegram the account says Web Push is not available there (and where to get it)');
ok((await page.locator('button:has-text("Включить уведомления")').count()) === 0, 'NOTIFICATIONS: no enable button that cannot work');
ok((await page.locator('.nc-panel:has-text("ПРИЛОЖЕНИЕ НА ТЕЛЕФОНЕ")').count()) === 0, 'the Home Screen install panel is hidden inside Telegram');
// purchase never starts inside Telegram
await page.goto(ORIGIN + '/favicon.svg'); await page.goto(ORIGIN + '/buy/habit-tracker#tgWebAppData=mock&tgWebAppVersion=8.0&tgWebAppPlatform=android'); await page.waitForSelector('.auth-card'); await page.waitForTimeout(1500);
const buy = await page.evaluate(() => ({ links: window.__tg.links.slice(), text: document.querySelector('main').innerText }));
ok(buy.links.length === 1 && /\/buy\/habit-tracker\?utm_source=telegram&utm_content=habit-tracker/.test(buy.links[0]) && /Оплата откроется в браузере/.test(buy.text), 'PURCHASE: inside Telegram the existing web checkout opens in the system browser, with attribution');
await browser.close().catch(() => {}); chrome.kill();
console.log(`\nTELEGRAM COMPAT: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
