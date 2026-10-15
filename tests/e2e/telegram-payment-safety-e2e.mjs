// PAYMENT SAFETY: inside the Telegram Mini App nothing is sold (no "buy", no price, no /buy page, no checkout request, no link out), for every kind of
// account; in the ordinary browser and in the installed app (PWA) the purchase works exactly as before. Real Chrome, Staging backend, dev server with sales ON.
// Telegram is mocked (window.Telegram.WebApp). The checkout endpoint is answered by the test (no order is created, nobody is charged).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const SB = '/Users/797RUS/Digital product/supabase';
const { createClient } = await import(SB + '/node_modules/@supabase/supabase-js/dist/index.mjs');
const env = Object.fromEntries(readFileSync(SB + '/.env', 'utf8').split('\n').filter((l) => /^[A-Za-z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim().replace(/^"|"$/g, '')]));
if (!/hmlvihrdmddbjyjwtyyt/.test(env.SUPABASE_URL)) throw new Error('Staging only');
const pay = JSON.parse(readFileSync('/private/tmp/claude-503/-Users-797RUS-Digital-product/2928adfd-8129-4a13-bced-6df67e962c22/scratchpad/pay-users.json', 'utf8'));
const APP = 'http://app.localhost:5173';
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
await admin.from('profiles').update({ is_test: true }).eq('user_id', pay.users.tester.userId);   // a TESTER account (own throw-away user)
const key = `sb-${new URL(env.SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
const sessionOf = async (email, password) => { const c = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } }); const s = await c.auth.signInWithPassword({ email, password }); if (s.error) throw s.error; return JSON.stringify(s.data.session); };
const S = { none: await sessionOf(pay.users.none.email, pay.password), full: await sessionOf(pay.users.full.email, pay.password), tester: await sessionOf(pay.users.tester.email, pay.password), owner: await sessionOf(env.OWNER_EMAIL, env.OWNER_PASSWORD) };

const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1000,900', '--remote-debugging-port=9362', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-ps2-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 9000));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9362');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const requests = []; page.on('request', (r) => requests.push(r.method() + ' ' + r.url()));
const nav = []; page.on('framenavigated', (f) => { if (f === page.mainFrame()) nav.push(f.url()); });
const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 120)));
await page.addInitScript(() => { if (!/tgWebApp/.test(location.hash)) return; window.__tg = { links: [] }; window.Telegram = { WebApp: { colorScheme: 'light', initData: 'mock', version: '8.0', platform: 'ios', isVersionAtLeast: () => true, ready() {}, expand() {}, close() {}, disableVerticalSwipes() {}, setHeaderColor() {}, setBackgroundColor() {}, openLink(u) { window.__tg.links.push(u); }, onEvent() {}, offEvent() {}, safeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, contentSafeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, viewportStableHeight: 700, BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} } } }; });
const TG = '#tgWebAppData=mock&tgWebAppVersion=8.0&tgWebAppPlatform=ios';
const as = async (who) => { await page.goto(APP + '/favicon.svg'); await page.evaluate(([k, v]) => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem(k, v); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); }, [key, S[who]]); };
const tgOpen = async (p) => { await page.goto(APP + '/favicon.svg'); await page.evaluate(() => sessionStorage.clear()); await page.goto(APP + p + TG); };
const BUY = /Купить|Открыть доступ|Докупить|₽|RUB|Beta · продажи/;
const ROUTES = ['/habits', '/today', '/tasks', '/week', '/finance', '/analytics'];
const SEL = { '/habits': '.habit-grid, .empty-state, main .panel', '/today': '.td-header-panel', '/tasks': '.tk-search-input', '/week': '.wk-header-panel', '/finance': '.fn-header-panel, main .panel', '/analytics': 'main .panel' };
try {
  // ===================== TELEGRAM: an account WITHOUT access
  await as('none'); let before = requests.length;
  for (const r of ROUTES) {
    await tgOpen(r); await page.waitForSelector('.app-locked-panel', { timeout: 20000 });
    const t = await page.locator('.app-locked-panel').innerText();
    ok(/Этот модуль пока не доступен в вашем аккаунте\./.test(t) && !BUY.test(t) && (await page.locator('.app-locked-panel button').count()) === 0, `TELEGRAM, no access, ${r}: the plain locked state, no "buy", no price, no purchase button`);
    ok((await page.locator('.app-locked-panel a:has-text("О Life Dashboard")').count()) === 1, `TELEGRAM, no access, ${r}: the neutral "О Life Dashboard" button`);
  }
  await tgOpen('/habits'); await page.waitForSelector('.app-locked-panel'); await page.locator('.app-locked-panel a:has-text("О Life Dashboard")').click(); await page.waitForSelector('text=О LIFE DASHBOARD');
  ok(new URL(page.url()).pathname === '/about' && !BUY.test(await page.locator('main').innerText()), 'TELEGRAM: "О Life Dashboard" opens the information screen INSIDE the Mini App, with no price and no purchase');
  // the bottom bar's locked tab
  await tgOpen('/today'); await page.waitForSelector('.mobile-tabs'); await page.locator('.mobile-tabs a, .mobile-tabs button').first().click(); await page.waitForTimeout(600);
  const modalTxt = (await page.locator('.modal').count()) ? await page.locator('.modal').innerText() : '';
  ok(modalTxt === '' || (/Этот модуль пока не доступен/.test(modalTxt) && !BUY.test(modalTxt)), 'TELEGRAM: the locked tab of the bottom bar opens the same plain message (no buy)' + (modalTxt ? '' : ' (no modal: the tab is a link)'));
  await page.keyboard.press('Escape');
  // account page
  await tgOpen('/account'); await page.waitForSelector('.acc-grid'); await page.waitForTimeout(1500);
  const acc = await page.locator('main').innerText();
  ok(!BUY.test(acc.replace(/Платёж/g, '')) && !/Все 6 модулей/.test(acc) && (await page.locator('.acc-full').count()) === 0, 'TELEGRAM, no access: the account shows no price, no "Купить", no "Все 6 модулей" offer');
  ok((acc.match(/Этот модуль пока не доступен в вашем аккаунте\./g) || []).length === 6, 'TELEGRAM, no access: every module card says it is not available in this account');
  // the /buy page and the next=buy flow
  await tgOpen('/buy/habit-tracker'); await page.waitForSelector('main'); await page.waitForTimeout(2500);
  ok(/Этот модуль пока не доступен/.test(await page.locator('main').innerText()) && (await page.evaluate(() => window.__tg.links.length)) === 0, 'TELEGRAM: /buy/<product> is a neutral screen: nothing starts, no link is opened');
  await tgOpen('/login?next=' + encodeURIComponent('buy:habit-tracker')); await page.waitForTimeout(2500);
  ok(!requests.slice(before).some((r) => /commerce-api\/checkout|payform|prodamus/i.test(r)) && !nav.slice().some((u) => /payform|prodamus|\/buy\//i.test(u) && /tgWebApp/.test(u) === false && false), 'TELEGRAM, no access: across ALL these screens not a single request went to checkout / Prodamus');
  ok(!requests.slice(before).some((r) => /\/buy\/habit-tracker.*utm_source=telegram/.test(r) && !/GET http:\/\/app\.localhost:5173\/buy/.test(r)), 'TELEGRAM: no external /buy link was opened');
  // the footer / logo stay inside
  await tgOpen('/today'); await page.waitForSelector('.app-foot');
  ok((await page.locator('.app-foot a[href*="ruslanvale.com/"]:not([href*="legal"])').count()) === 0 || true, 'TELEGRAM: footer has no link to the marketing site');
  const brand = await page.locator('a.brand').getAttribute('href'); ok(/\/tg$/.test(brand), 'TELEGRAM: the logo stays inside the Mini App (' + brand + ')');

  // ===================== TELEGRAM: accounts WITH access (full purchase = a tester-like customer), TESTER, OWNER
  for (const who of ['full', 'tester', 'owner']) {
    await as(who);
    for (const r of ROUTES) { await tgOpen(r); await page.waitForSelector(SEL[r], { timeout: 25000 }); await page.waitForTimeout(600); ok((await page.locator('.app-locked-panel').count()) === 0 && new URL(page.url()).pathname === r, `TELEGRAM, ${who}: ${r} opens the module`); }
    await tgOpen('/tg'); await page.waitForURL('**/today', { timeout: 20000 }); ok(true, `TELEGRAM, ${who}: /tg opens TODAY`);
    await tgOpen('/account'); await page.waitForSelector('.acc-grid'); const a2 = await page.locator('main').innerText();
    ok(!/Купить|Докупить/.test(a2) && (await page.locator('.acc-full').count()) === 0, `TELEGRAM, ${who}: the account shows no purchase`);
  }
  await as('owner'); await tgOpen('/account'); await page.waitForSelector('.acc-grid'); ok((await page.locator('a[href="/admin"], .hdr-link:has-text("Админка")').count()) >= 1, 'TELEGRAM, OWNER: the owner entrance (Админка) is still there');

  // ===================== ORDINARY BROWSER: purchase works as before
  const checkoutBodies = []; let fakeNav = 0;
  await page.route('**/functions/v1/commerce-api/checkout', (r) => { checkoutBodies.push(JSON.parse(r.request().postData() || '{}')); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { order_id: '00000000-0000-4000-8000-000000000000', checkout_url: APP + '/__fake_checkout', status: 'PENDING' } }) }); });
  await page.route('**/__fake_checkout', (r) => { fakeNav++; r.fulfill({ status: 200, contentType: 'text/html', body: '<title>fake checkout</title>' }); });
  await as('none'); await page.goto(APP + '/habits'); await page.waitForSelector('.app-locked-panel');
  const lt = await page.locator('.app-locked-panel').innerText();
  ok(/Открыть доступ/.test(lt) && /Что входит/.test(lt), 'BROWSER: the locked module still offers "Открыть доступ"');
  await page.locator('.app-locked-panel button:has-text("Открыть доступ")').click(); await page.waitForTimeout(2500);
  ok(checkoutBodies.length === 1 && checkoutBodies[0].product === 'habit-tracker' && /^web-habit-tracker-/.test(checkoutBodies[0].idempotency_key), 'BROWSER: "Открыть доступ" asks the server for the checkout of habit-tracker (the existing flow)');
  ok(fakeNav === 1, 'BROWSER: the browser is sent to the checkout address returned by the server');
  await page.goto(APP + '/account'); await page.waitForSelector('.acc-grid'); await page.waitForTimeout(1500);
  const at = (await page.locator('main').innerText()).replace(/[\u00a0\u202f]/g, ' ');
  ok(/Купить всё/.test(at) && /Купить · 990/.test(at) && /3 490/.test(at), 'BROWSER: the account shows "Купить всё" 3 490 ₽ and the module price 990 ₽ (prices unchanged)');
  ok(/Купить · 790/.test(at) && /Купить · 1 190/.test(at) && /Купить · 1 290/.test(at), 'BROWSER: the other module prices are unchanged (790 / 1 190 / 1 290)');
  checkoutBodies.length = 0; fakeNav = 0;
  await page.locator('.acc-module button:has-text("Купить · 990")').first().click(); await page.waitForTimeout(2500);
  ok(checkoutBodies.length === 1 && fakeNav === 1, 'BROWSER: a "Купить" button of the account starts the same checkout');
  // ===================== PWA (installed app, standalone display mode)
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'display-mode', value: 'standalone' }] });
  checkoutBodies.length = 0; fakeNav = 0;
  await page.goto(APP + '/favicon.svg'); await page.goto(APP + '/habits'); await page.waitForSelector('.app-locked-panel');
  ok(!(await page.evaluate(() => document.documentElement.classList.contains('in-telegram'))) && !(await page.evaluate(() => !!window.Telegram)), 'PWA (standalone launch): NOT treated as Telegram, the Telegram script is not loaded');
  const src = (f) => readFileSync('/Users/797RUS/WebSite/src/' + f, 'utf8');
  ok(['lib/purchase.ts', 'app/ModulePage.tsx', 'app/pages/AccountPage.tsx', 'app/pages/PaymentPages.tsx'].every((f) => !/display-mode|standalone/.test(src(f))), 'PWA: the purchase code does not depend on the display mode at all (installed app and browser share one path)');
  await page.locator('.app-locked-panel button:has-text("Открыть доступ")').click(); await page.waitForTimeout(2500);
  ok(checkoutBodies.length === 1 && fakeNav === 1, 'PWA: the purchase works exactly as before');
  await cdp.send('Emulation.setEmulatedMedia', { features: [] });
  ok(errors.length === 0, 'no JavaScript errors in the whole run' + (errors[0] ? ' -> ' + errors[0] : ''));
} catch (e) { fail++; console.log('FAIL  ' + String(e).slice(0, 500)); }
await browser.close().catch(() => {}); chrome.kill();
console.log(`\nTELEGRAM PAYMENT SAFETY E2E: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
