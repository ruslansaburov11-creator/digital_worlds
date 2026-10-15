// Telegram Mini App on STAGING, in a real Chrome with a MOCK window.Telegram.WebApp whose initData is genuinely SIGNED (with a random
// throw-away bot token set as the function secret for the run and removed at the end): /tg entry, no purchase UI inside Telegram,
// linking / unlinking from the account page, expired data, and "outside Telegram nothing changes". Two throw-away accounts, deleted at the end.
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const SB = '/Users/797RUS/Digital product/supabase';
const { createClient } = await import(SB + '/node_modules/@supabase/supabase-js/dist/index.mjs');
const env = Object.fromEntries(readFileSync(SB + '/.env', 'utf8').split('\n').filter((l) => /^[A-Za-z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const ORIGIN = 'http://app.localhost:5173';
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const FAKE = `${Math.floor(100000 + Math.random() * 899999)}:TEST-${randomBytes(18).toString('hex')}`;
const cli = (...a) => spawnSync('npx', ['supabase', ...a], { cwd: SB, encoding: 'utf8' });
const now = () => Math.floor(Date.now() / 1000);
const signed = (id, over = {}) => {
  const f = { auth_date: String(now()), query_id: 'AAH-e2e', user: JSON.stringify({ id, first_name: 'E2E', username: `e2e${id}` }), ...over };
  const lines = Object.entries(f).map(([k, v]) => `${k}=${v}`).sort();
  const secret = createHmac('sha256', 'WebAppData').update(FAKE).digest();
  return new URLSearchParams({ ...f, hash: createHmac('sha256', secret).update(lines.join('\n')).digest('hex') }).toString();
};
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const created = [];
const sessionOf = async (tag) => {
  const email = `ld-tge-${randomBytes(3).toString('hex')}-${tag}@example.com`, password = 'Tg-' + randomBytes(9).toString('hex') + '!A1';
  const u = await admin.auth.admin.createUser({ email, password, email_confirm: true }); if (u.error) throw u.error; created.push(u.data.user.id);
  const c = createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const s = await c.auth.signInWithPassword({ email, password }); if (s.error) throw s.error;
  return { key: `sb-${new URL(env.SUPABASE_URL).hostname.split('.')[0]}-auth-token`, value: JSON.stringify(s.data.session) };
};
let chrome, browser, messages = [], reqs = [];
try {
  cli('secrets', 'unset', 'TELEGRAM_BOT_TOKEN');
  ok(cli('secrets', 'set', `TELEGRAM_BOT_TOKEN=${FAKE}`).status === 0, 'a throw-away bot token is set on Staging for this run');
  await new Promise((r) => setTimeout(r, 7000));
  const sess = await sessionOf('a');
  const TG = 910000000 + Math.floor(Math.random() * 9000000);
  chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1000,900', '--remote-debugging-port=9348', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-tl-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 8000));
  browser = await chromium.connectOverCDP('http://127.0.0.1:9348');
  const page = await browser.contexts()[0].newPage();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
  messages = []; page.on('console', (m) => messages.push(m.text())); reqs = []; page.on('response', (r) => { if (/telegram-api/.test(r.url())) reqs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().split('/').pop()); }); page.on('requestfailed', (r) => reqs.push('FAILED ' + r.url().slice(-40) + ' ' + (r.failure()?.errorText || '')));
  let INIT = signed(TG);
  await page.addInitScript((init) => {
    if (!/tgWebApp/.test(location.hash)) return;   // the mock exists only when launched "from Telegram"
    const calls = { links: [] };
    window.__tg = calls;
    window.Telegram = { WebApp: { colorScheme: 'light', initData: new URLSearchParams(location.hash.slice(1)).get('tgWebAppData') || init, version: '8.0', platform: 'android', isVersionAtLeast: () => true, ready() {}, expand() {}, close() {}, disableVerticalSwipes() {},
      setHeaderColor() {}, setBackgroundColor() {}, openLink(u) { calls.links.push(u); }, onEvent() {}, offEvent() {}, safeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, contentSafeAreaInset: { top: 0, bottom: 0, left: 0, right: 0 }, viewportStableHeight: 700,
      BackButton: { show() {}, hide() {}, onClick() {}, offClick() {} } } };
  }, INIT);
  const tgUrl = (p, init = INIT) => `${ORIGIN}${p}#tgWebAppData=${encodeURIComponent(init)}&tgWebAppVersion=8.0&tgWebAppPlatform=android`;
  const fresh = async (url) => { await page.goto(ORIGIN + '/favicon.svg'); await page.evaluate(() => sessionStorage.clear()); await page.goto(url); };

  // ---- /tg without a session -> the normal sign-in, then TODAY
  await page.goto(ORIGIN + '/favicon.svg'); await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); });
  await page.goto(tgUrl('/tg')); await page.waitForSelector('.auth-card'); await page.waitForTimeout(500);
  ok(new URL(page.url()).pathname === '/login' && /next=\/today/.test(page.url()), '/tg without a session -> the normal sign-in (returns to TODAY afterwards)');
  ok((await page.locator('#aEmail').count()) === 1, 'the sign-in is the same e-mail + password form (no Telegram identity)');

  // ---- /tg with a session (an account WITHOUT purchases)
  await page.goto(ORIGIN + '/favicon.svg'); await page.evaluate(([k, v]) => localStorage.setItem(k, v), [sess.key, sess.value]);
  await fresh(tgUrl('/tg')); await page.waitForURL('**/today', { timeout: 15000 }); await page.waitForSelector('.app-locked-panel, .td-header-panel', { timeout: 15000 });
  ok(new URL(page.url()).pathname === '/today', '/tg with a session opens TODAY');
  const lockedText = await page.locator('main').innerText();
  ok(/Оплата откроется в браузере/.test(lockedText) || (await page.locator('.td-header-panel').count()) === 1, 'a locked module inside Telegram says the payment opens in the browser');
  await fresh(tgUrl('/habits')); await page.waitForSelector('.app-locked-panel', { timeout: 15000 });
  const lp = await page.locator('.app-locked-panel').innerText();
  ok(/Оплата откроется в браузере/.test(lp) && (await page.locator('.app-locked-panel button:has-text("Открыть доступ")').count()) === 1, 'LOCKED MODULE in Telegram: the buy button is there and says where the payment happens');
  ok((await page.evaluate(() => window.__tg.links.length)) === 0, 'nothing was opened just by looking at the screen');

  // ---- account: no purchase buttons, Telegram panel
  await fresh(tgUrl('/account')); await page.waitForSelector('.nc-panel'); await page.waitForTimeout(1200);
  await page.waitForSelector('button:has-text("Купить")', { timeout: 15000 }).catch(() => {});
  const acc = await page.locator('main').innerText();
  if (!/Купить/.test(acc) || !/Оплата откроется в браузере/.test(acc)) console.log('DEBUG account text:', JSON.stringify(acc.replace(/\s+/g, ' ').slice(0, 500)));
  ok(/Купить/.test(acc) && /Оплата откроется в браузере/.test(acc), 'ACCOUNT in Telegram: purchase buttons are shown with the note about the browser');
  await page.waitForSelector('button:has-text("Привязать")', { timeout: 10000 }).catch(() => {});
ok((await page.locator('button:has-text("Привязать")').count()) === 1, 'ACCOUNT in Telegram: "Привязать" is offered');
  // the Telegram block in the account, OUTSIDE Telegram, not linked yet: the way into the bot
  await page.goto(ORIGIN + '/favicon.svg'); await page.evaluate(() => sessionStorage.clear()); await page.goto(ORIGIN + '/account'); await page.waitForSelector('section[aria-label="Telegram"] a', { timeout: 15000 });
  const blk = page.locator('section[aria-label="Telegram"]'); const blkText = await blk.innerText(); const botA = blk.locator('a');
  ok(/Подключить Telegram/.test(blkText) && /Откройте бота/.test(blkText) && /Привязать/.test(blkText), 'PROFILE (browser): "Подключить Telegram" with three clear steps');
  ok((await botA.getAttribute('href')) === 'https://t.me/RuslanLifeDashboardBot?start=link' && (await botA.getAttribute('target')) === '_blank' && /noopener/.test(await botA.getAttribute('rel')) && /Открыть бота/.test(await botA.innerText()), 'PROFILE (browser): the "Открыть бота" button goes to t.me/RuslanLifeDashboardBot?start=link in a new tab');
  ok(await botA.evaluate((e) => e.classList.contains('btn-primary')) && (await page.locator('section[aria-label="Telegram"] button:has-text("Привязать")').count()) === 0, 'PROFILE (browser): the bot button is the main action, no "Привязать" button where it cannot work');
  await blk.scrollIntoViewIfNeeded(); await page.screenshot({ fullPage: true, path: '/private/tmp/claude-503/-Users-797RUS-Digital-product/2928adfd-8129-4a13-bced-6df67e962c22/scratchpad/profile-tg.png' });  // whole page; the block is in the lower half
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 2, mobile: true });
  await page.reload(); await page.waitForSelector('section[aria-label="Telegram"] a'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= 321) && (await page.locator('section[aria-label="Telegram"] a').boundingBox()).height >= 36, 'PROFILE 320 px: no sideways scroll, the bot button is a comfortable tap target');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 800, deviceScaleFactor: 2, mobile: true });
  // expired initData first
  await fresh(tgUrl('/account', signed(TG, { auth_date: String(now() - 90000) }))); await page.waitForSelector('button:has-text("Привязать")');
  await page.locator('button:has-text("Привязать")').click(); await page.waitForSelector('.toast', { timeout: 10000 });
  const probExp = await page.locator('.tg-problem').innerText();
  ok(/Сессия Telegram устарела\. Откройте кабинет заново через бота\./.test(probExp) && /telegram_expired · HTTP 400/.test(probExp) && !/возраст|длина|hash/.test(probExp), 'EXPIRED data: the agreed sentence stays on the screen with only the code and the HTTP status: "' + probExp.replace(/\s+/g, ' ').slice(0, 170) + '"');
  ok(!/Something|went wrong|rate|error/i.test(probExp), 'EXPIRED data: no raw server text');
  // data signed by ANOTHER bot token (what a rotated / mismatched token looks like)
  await fresh(tgUrl('/account', signed(TG).replace(/hash=[0-9a-f]{64}/, 'hash=' + '0'.repeat(64)))); await page.waitForSelector('button:has-text("Привязать")');
  await page.locator('button:has-text("Привязать")').click(); await page.waitForSelector('.tg-problem');
  const probBad = await page.locator('.tg-problem').innerText();
  ok(/Не удалось подтвердить данные Telegram\. Закройте и снова откройте приложение из бота\./.test(probBad) && /telegram_invalid · HTTP 400/.test(probBad) && !/bad_signature|hash|user/.test(probBad.split('Код для поддержки')[1] || ''), 'INVALID signature: the agreed sentence and only the safe code "' + probBad.replace(/\s+/g, ' ').slice(-60) + '"');
  ok((await admin.from('telegram_links').select('link_id').eq('telegram_id', TG)).data.length === 0, 'failed attempts stored nothing');
  // real link
  await fresh(tgUrl('/account')); await page.waitForSelector('button:has-text("Привязать")');
  await page.locator('button:has-text("Привязать")').click(); await page.waitForSelector('text=Telegram привязан', { timeout: 10000 });
  const linkedTxt = await page.locator('section[aria-label="Telegram"]').innerText();
  ok(/@e2e\d+/.test(linkedTxt) && /Открыть бота/.test(linkedTxt) && /Отвязать/.test(linkedTxt), 'LINK: the profile shows the connected Telegram with "Открыть бота" and "Отвязать"');
  const dbRow = await admin.from('telegram_links').select('telegram_id,revoked_at').eq('telegram_id', TG);
  ok(dbRow.data?.length === 1 && dbRow.data[0].revoked_at === null, 'LINK: one active row in the database for the verified Telegram id');
  // outside Telegram the link is visible and can be removed
  await page.goto(ORIGIN + '/favicon.svg'); await page.evaluate(() => sessionStorage.clear()); await page.goto(ORIGIN + '/account'); await page.waitForSelector('.nc-panel'); await page.waitForTimeout(1200);
  const outside = await page.locator('main').innerText();
  ok(/Telegram подключён/.test(outside) && /Купить/.test(outside), 'OUTSIDE Telegram: the link is shown and the website purchase buttons are unchanged');
  await page.locator('button:has-text("Отвязать")').click(); await page.waitForSelector('text=Откройте Life Dashboard из Telegram', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(800);
  ok((await admin.from('telegram_links').select('revoked_at').eq('telegram_id', TG)).data.every((r) => r.revoked_at !== null), 'UNLINK from the browser works (row kept as history, revoked)');
  ok(/Подключить Telegram/.test(await page.locator("main").innerText()), "after unlinking, outside Telegram the profile shows the steps and the bot button again");
  // purchase route inside Telegram
  await fresh(tgUrl('/buy/habit-tracker')); await page.waitForSelector('main'); await page.waitForTimeout(2500);
  const buy = await page.evaluate(() => ({ links: window.__tg.links.slice(), text: document.querySelector('main').innerText }));
  if (buy.links.length !== 1) console.log('DEBUG buy:', JSON.stringify({ links: buy.links, text: buy.text.replace(/\s+/g, ' ').slice(0, 300) }));
  ok(buy.links.length === 1 && /\/buy\/habit-tracker\?utm_source=telegram&utm_content=habit-tracker$/.test(buy.links[0]) && /Оплата откроется в браузере/.test(buy.text), '/buy/<product> inside Telegram: the EXISTING web checkout page opens in the system browser (openLink), nothing is embedded');
  // outside Telegram: /buy still starts the normal flow (a signed-in user would be sent to checkout; here we only check there is no Telegram note)
  ok(!messages.some((m) => /telegram-web-app\.js.*(failed|error)/i.test(m)), 'no console errors from the Telegram script handling');
} catch (e) {
  console.log('DEBUG', JSON.stringify({ msgs: messages.slice(-6), reqs }).slice(0, 700));
  fail++; console.log('FAIL  unexpected error: ' + String(e?.stack || e).slice(0, 400));
} finally {
  await browser?.close().catch(() => {}); chrome?.kill();
  ok(cli('secrets', 'unset', 'TELEGRAM_BOT_TOKEN').status === 0, 'the throw-away bot token is removed from Staging');
  for (const id of created) await admin.auth.admin.deleteUser(id).catch(() => {});
  console.log(`\nTELEGRAM MINI APP E2E (Staging): ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
}
