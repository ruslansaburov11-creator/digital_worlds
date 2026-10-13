// The Telegram entrance, end to end in a real Chrome (Staging backend, dev server with sales on): the secondary "Открыть в Telegram" link on the
// product cards, the Mini App deep-link routes (signed out and signed in), first-touch attribution (source=telegram, content=<product>),
// and that the ordinary browser is unaffected. Telegram is mocked (window.Telegram.WebApp); nothing real is sent.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
const SITE = 'http://localhost:5173', APP = 'http://app.localhost:5173';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1280,1000', '--remote-debugging-port=9361', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-te-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 7000));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9361');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
const SLUGS = ['habit-tracker', 'task-tracker', 'today', 'weekly-planner', 'finance-tracker', 'analytics', 'full-life-dashboard'];
try {
  // ================= the website: product cards
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.goto(SITE + '/#products'); await page.waitForSelector('.product-card', { timeout: 30000 }); await page.waitForTimeout(2500);
  const cards = await page.locator('.product-card').count();
  ok(cards === 7, `SITE: ${cards} product cards`);
  for (const slug of SLUGS) {
    const card = page.locator(`#product-${slug}`);
    const link = card.locator('a.product-tg-link');
    const href = await link.getAttribute('href');
    ok(href === `https://t.me/RuslanLifeDashboardBot?start=${slug}`, `SITE ${slug}: "Открыть в Telegram" -> ${href}`);
  }
  const l0 = page.locator('#product-habit-tracker a.product-tg-link');
  ok((await l0.getAttribute('target')) === '_blank' && /noopener/.test(await l0.getAttribute('rel')), 'SITE: the link opens in a new tab with rel="noopener noreferrer"');
  const geo = await page.evaluate(() => { const c = document.querySelector('#product-habit-tracker'); const b = c.querySelector('.product-card-footer .btn'); const a = c.querySelector('a.product-tg-link'); const bs = getComputedStyle(b), as = getComputedStyle(a); const br = b.getBoundingClientRect(), ar = a.getBoundingClientRect(); return { btnText: b.textContent.trim(), btnFont: parseFloat(bs.fontSize), linkFont: parseFloat(as.fontSize), btnArea: br.width * br.height, linkArea: ar.width * ar.height, order: !!(b.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING), linkColorAlpha: as.color }; });
  ok(geo.btnText === 'Купить' && geo.linkFont < geo.btnFont && geo.linkArea < geo.btnArea && geo.order, `SITE: the Telegram link is secondary: text ${geo.linkFont}px vs button ${geo.btnFont}px, smaller area, placed after "Купить"`);
  ok(await page.locator('#product-habit-tracker .product-card-footer .btn').isVisible(), 'SITE: "Купить" is untouched');
  await page.locator('#product-habit-tracker').scrollIntoViewIfNeeded(); await page.screenshot({ path: '/private/tmp/claude-503/-Users-797RUS-Digital-product/2928adfd-8129-4a13-bced-6df67e962c22/scratchpad/card-tg.png', clip: await page.locator('#product-habit-tracker').boundingBox() });
  await page.goto(SITE + '/#product-analytics'); await page.waitForTimeout(2500);
  const inView = await page.evaluate(() => { const r = document.querySelector('#product-analytics')?.getBoundingClientRect(); return !!r && r.top < innerHeight && r.bottom > 0; });
  ok(inView, 'SITE: the #product-<slug> anchor used by "Посмотреть на сайте" scrolls to the card');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 800, deviceScaleFactor: 2, mobile: true });
  await page.goto(SITE + '/#products'); await page.waitForSelector('.product-card'); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 376), 'SITE 375 px: no sideways scroll with the new link');
  ok((await page.locator('#product-habit-tracker a.product-tg-link').boundingBox()).height >= 30, 'SITE 375 px: the link has a comfortable tap height');

  // ================= the Mini App: routes, attribution
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
  await page.addInitScript(() => { if (!/tgWebApp/.test(location.hash)) return; window.__tg = { links: [] }; window.Telegram = { WebApp: { colorScheme: 'light', initData: new URLSearchParams(location.hash.slice(1)).get('tgWebAppData') || 'mock', version: '8.0', platform: 'ios', isVersionAtLeast: () => true, ready() {}, expand() {}, close() {}, disableVerticalSwipes() {}, setHeaderColor() {}, setBackgroundColor() {}, openLink(u) { window.__tg.links.push(u); }, onEvent() {}, offEvent() {}, safeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, contentSafeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, viewportStableHeight: 700, BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} } } }; });
  const TG = '#tgWebAppData=mock&tgWebAppVersion=8.0&tgWebAppPlatform=ios';
  const fresh = async (url, { clear = true } = {}) => { await page.goto(APP + '/favicon.svg'); await page.evaluate((c) => { sessionStorage.clear(); if (c) localStorage.clear(); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); }, clear); await page.goto(url); };
  const ROUTES = { 'habit-tracker': '/habits', 'task-tracker': '/tasks', today: '/today', 'weekly-planner': '/week', 'finance-tracker': '/finance', analytics: '/analytics', 'full-life-dashboard': '/' };
  for (const [slug, route] of Object.entries(ROUTES)) {
    await fresh(`${APP}${route}?utm_source=telegram&utm_content=${slug}${TG}`); await page.waitForSelector('.auth-card', { timeout: 20000 }); await page.waitForTimeout(600);
    const ft = await page.evaluate(() => JSON.parse(localStorage.getItem('dw_first_touch') || '{}'));
    const u = new URL(page.url());
    ok(u.pathname === '/login' && (route === '/' || u.searchParams.get('next') === route), `MINI APP signed out ${route}: goes to the normal sign-in${route === '/' ? '' : ' and remembers ' + route}`);
    ok(ft.source === 'telegram' && ft.content === slug, `MINI APP ${route}: attribution source=telegram, content=${slug}`);
    ok(await page.evaluate(() => document.documentElement.classList.contains('in-telegram')), `MINI APP ${route}: recognised as Telegram`);
  }
  // sign-up carries the attribution to Supabase
  await fresh(`${APP}/habits?utm_source=telegram&utm_content=habit-tracker${TG}`); await page.waitForSelector('.auth-card');
  let body = null; await page.route('**/auth/v1/signup**', (r) => { body = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'x', email: 'x@example.com' }) }); });
  await page.goto(`${APP}/register?next=${encodeURIComponent('/habits')}`); await page.waitForSelector('#aEmail');
  await page.fill('#aEmail', 'someone@example.com'); await page.fill('#aPass', 'long-enough-pass-1'); await page.locator('input[type=checkbox]').nth(0).check(); await page.locator('input[type=checkbox]').nth(1).check(); await page.locator('button.auth-submit').click(); await page.waitForTimeout(1500);
  ok(body?.data?.source === 'telegram' && body?.data?.content === 'habit-tracker', `SIGN-UP: Supabase receives source=${body?.data?.source}, content=${body?.data?.content}`);
  await page.unroute('**/auth/v1/signup**');
  // the menu button (no utm) is still Telegram
  await fresh(`${APP}/tg${TG}`); await page.waitForSelector('.auth-card'); await page.waitForTimeout(500);
  const ft2 = await page.evaluate(() => JSON.parse(localStorage.getItem('dw_first_touch') || '{}'));
  ok(ft2.source === 'telegram' && ft2.content === 'menu', `MENU BUTTON /tg without utm: attribution source=${ft2.source}, content=${ft2.content}`);
  // the first touch is never overwritten
  await page.goto(`${APP}/habits?utm_source=other&utm_content=zzz${TG}`); await page.waitForTimeout(800);
  ok((await page.evaluate(() => JSON.parse(localStorage.getItem('dw_first_touch') || '{}'))).source === 'telegram', 'ATTRIBUTION: first touch stays (not overwritten by a later visit)');
  // ordinary browser unaffected
  const plain = await browser.contexts()[0].newPage();
  await plain.goto(APP + '/favicon.svg'); await plain.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await plain.goto(`${APP}/login?utm_source=instagram&utm_content=reel1`); await plain.waitForSelector('.auth-card');
  ok(!(await plain.evaluate(() => document.documentElement.classList.contains('in-telegram'))) && (await plain.evaluate(() => JSON.parse(localStorage.getItem('dw_first_touch') || '{}'))).source === 'instagram', 'ORDINARY BROWSER: no Telegram mode, attribution works as before (source=instagram)');
  ok(await plain.evaluate(() => !window.Telegram), 'ORDINARY BROWSER: the Telegram script is never loaded');
  await plain.close();

  // ================= signed in: every deep link opens its module
  const SEL = { '/habits': '.habit-grid', '/tasks': '.tk-search-input', '/today': '.td-header-panel', '/week': '.wk-header-panel', '/finance': '.fn-header-panel, .panel', '/analytics': '.panel' };
  await page.goto(APP + '/favicon.svg'); await page.evaluate(([k, v]) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem(k, v); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); }, [qa.key, qa.value]);
  for (const [route, sel] of Object.entries(SEL)) {
    await page.goto(APP + '/favicon.svg'); await page.evaluate(() => sessionStorage.clear());
    await page.goto(`${APP}${route}?utm_source=telegram&utm_content=x${TG}`); await page.waitForSelector(sel, { timeout: 25000 }); await page.waitForTimeout(800);
    ok(new URL(page.url()).pathname === route && (await page.locator('.app-locked-panel').count()) === 0, `MINI APP signed in ${route}: the module opens directly`);
  }
  await page.goto(APP + '/favicon.svg'); await page.evaluate(() => sessionStorage.clear()); await page.goto(`${APP}/?utm_source=telegram&utm_content=full-life-dashboard${TG}`); await page.waitForSelector('.habit-grid', { timeout: 25000 });
  ok(new URL(page.url()).pathname === '/habits', 'MINI APP signed in / : the general entrance opens the app');
  await page.goto(APP + '/favicon.svg'); await page.evaluate(() => sessionStorage.clear()); await page.goto(`${APP}/tg${TG}`); await page.waitForURL('**/today', { timeout: 20000 });
  ok(new URL(page.url()).pathname === '/today', 'MINI APP signed in /tg (the menu button): opens TODAY');
  ok(errors.length === 0, 'no JavaScript errors in the whole run' + (errors[0] ? ' -> ' + errors[0] : ''));
} catch (e) { fail++; console.log('FAIL  ' + String(e).slice(0, 400)); }
await browser.close().catch(() => {}); chrome.kill();
console.log(`\nTELEGRAM ENTRANCE E2E: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
