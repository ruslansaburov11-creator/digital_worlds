// End-to-end test of Smart Reminders on STAGING with a real Chrome: permission states, subscribe, a real web push from the
// deployed worker through the real push service, the notification shown by the service worker, deep link, dedupe, logout.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
const SB = '/Users/797RUS/Digital product/supabase';
const readEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split('\n').filter((l) => /^[A-Za-z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const env = readEnv(SB + '/.env');
const URL_ = env.SUPABASE_URL, SERVICE = env.SUPABASE_SECRET_KEY, PUB = env.SUPABASE_PUBLISHABLE_KEY, CRON = env.NOTIFY_CRON_SECRET;
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
const session = JSON.parse(qa.value);
const ORIGIN = 'http://app.localhost:5173';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const rest = async (path, init = {}, token = SERVICE) => { const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SERVICE, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) } }); const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : null }; };
const uid = (await rest(`profiles?auth_subject=eq.${session.user.id}&select=user_id`)).body[0].user_id;
const subs = async () => (await rest(`push_subscriptions?user_id=eq.${uid}&select=subscription_id,endpoint`)).body;
await rest(`push_subscriptions?user_id=eq.${uid}`, { method: 'DELETE' });
const worker = async () => (await (await fetch(`${URL_}/functions/v1/notify-worker`, { method: 'POST', headers: { 'x-cron-secret': CRON } })).json());

// a normal (non-incognito) Chrome profile: Chrome does not support the Push API in incognito mode
const profile = mkdtempSync(path.join(tmpdir(), 'ld-push-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const bcdp = await browser.newBrowserCDPSession();
const setPerm = async (setting) => { await bcdp.send('Browser.setPermission', { permission: { name: 'notifications' }, setting, origin: ORIGIN }); };
const open = async (ctx, path) => {
  const page = await ctx.newPage();
  await page.goto(ORIGIN + '/login');
  await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('ht_theme', 'light'); localStorage.removeItem('ld_notify_prompt_dismissed'); }, [qa.key, qa.value]);
  await page.goto(ORIGIN + path);
  return page;
};

// ---------------------------------------------------------------- 1. permission DENIED
{
  const ctx = browser.contexts()[0];
  await setPerm('denied');
  const page = await open(ctx, '/habits');
  await page.waitForSelector('.top-row', { timeout: 20000 });
  ok((await page.locator('.notify-prompt').count()) === 0, 'DENIED: no invitation banner is shown');
  await page.goto(ORIGIN + '/account');
  await page.waitForSelector('.nc-panel');
  ok(/заблокированы/.test(await page.locator('.nc-panel').innerText()), 'DENIED: the account explains how to unblock notifications');
  ok((await page.locator('button:has-text("Включить уведомления")').count()) === 0, 'DENIED: there is no enable button that could not work');
}

// ---------------------------------------------------------------- 2. ALLOWED: invitation, subscribe, real push, deep link, dedupe
const ctx = browser.contexts()[0];
await setPerm('prompt');                                      // the default state: the browser asks only when the page asks
let page = await open(ctx, '/habits');
await page.waitForSelector('.top-row', { timeout: 20000 });
ok(await page.locator('.notify-prompt').isVisible(), 'DEFAULT: the own invitation is shown first (no browser dialog yet)');
ok(/Хотите, чтобы Life Dashboard напоминал/.test(await page.locator('.notify-prompt').innerText()), 'the invitation has the agreed wording');
ok(!!(await page.evaluate(() => navigator.serviceWorker.getRegistration('/'))), 'the service worker is registered');
ok((await subs()).length === 0, 'nothing is subscribed before the user presses the button');
await setPerm('granted');                                     // what the person does in the browser dialog after pressing the button
await page.locator('.notify-prompt button:has-text("Включить уведомления")').click();
await page.waitForFunction(() => !document.querySelector('.notify-prompt'), null, { timeout: 25000 }).catch(() => {});
const mine = await subs();
ok(mine.length === 1 && mine[0].endpoint.startsWith('https://'), 'ALLOWED: this browser is subscribed and stored for the signed-in user only');
const tz = (await rest(`profiles?user_id=eq.${uid}&select=timezone`)).body[0].timezone;
ok(tz === Intl.DateTimeFormat().resolvedOptions().timeZone, 'TIME ZONE: the profile zone was taken from the browser (' + tz + ')');
await page.goto(ORIGIN + '/account');
await page.waitForSelector('.nc-panel');
ok(/включены на этом устройстве/.test(await page.locator('.nc-panel').innerText()), 'the account shows notifications are on for this device');

// a habit whose reminder time is NOW (in the profile time zone) and which is not done today
const nowLocal = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const token = session.access_token;
await rest(`habits?name=eq.E2E%20Push`, { method: 'DELETE' }, token);
const made = await rest('habits', { method: 'POST', body: JSON.stringify({ name: 'E2E Push', emoji: '🔔', target: 20, reminder_enabled: true, reminder_time: nowLocal, reminder_days: [1, 2, 3, 4, 5, 6, 7] }) }, token);
ok(made.status === 201, 'a habit with a reminder is saved through the normal API (status ' + made.status + ')');
const habitId = made.body?.[0]?.habit_id;
const run1 = await worker();
ok(run1.due >= 1 && run1.sent >= 1, 'the DEPLOYED worker found the reminder and the real push service accepted it: ' + JSON.stringify(run1));
let shown = [];
for (let i = 0; i < 30 && !shown.length; i++) { await page.waitForTimeout(1000); shown = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return (await r.getNotifications()).map((n) => ({ title: n.title, body: n.body, url: n.data && n.data.url })); }); }
ok(shown.length >= 1, 'the service worker received the push and showed a notification');
const mineN = shown.find((n) => /E2E Push/.test(n.title));
ok(!!mineN && /Сегодня ещё не отмечено/.test(mineN.body) && /до цели осталось 20/.test(mineN.body), 'the text reflects the data: ' + (mineN && mineN.body));
ok(mineN && mineN.url === ORIGIN + '/habits', 'DEEP LINK: the notification opens ' + (mineN && mineN.url));
const run2 = await worker();
ok(run2.due === 0, 'DUPLICATE PREVENTION: the next worker run produces nothing');
// a done habit gets no reminder
await rest(`notification_log?user_id=eq.${uid}`, { method: 'DELETE' });
await rest('habit_logs', { method: 'POST', body: JSON.stringify({ habit_id: habitId, log_date: new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(new Date()) }) }, token);
const run3 = await worker();
ok(run3.due === 0, 'STATE AWARE: the habit is already done today, so no reminder is produced');

// ---------------------------------------------------------------- 3. REVOKED in the browser settings
await setPerm('denied');
await page.reload();
await page.waitForSelector('.nc-panel');
await page.waitForTimeout(1500);
ok(/заблокированы/.test(await page.locator('.nc-panel').innerText()), 'REVOKED: after the browser blocks notifications the account shows the blocked state');
await setPerm('granted');

// ---------------------------------------------------------------- 4. LOGOUT removes this device
await page.reload();
await page.waitForSelector('.nc-panel');
await page.waitForTimeout(1500);
ok((await subs()).length === 1, 'the device is still known before logging out');
await page.locator('.app-header button:has-text("Выйти")').click();
await page.waitForURL('**/login', { timeout: 15000 });
await page.waitForTimeout(1000);
ok((await subs()).length === 0, 'LOGOUT: the device subscription is removed on the server');
ok((await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration('/'); return r ? !!(await r.pushManager.getSubscription()) : false; })) === false, 'LOGOUT: the browser has no push subscription left');

// cleanup
await rest(`habits?habit_id=eq.${habitId}`, { method: 'DELETE' }, token).catch(() => {});
await rest(`habit_logs?habit_id=eq.${habitId}`, { method: 'DELETE' }, token).catch(() => {});
await rest(`habits?habit_id=eq.${habitId}`, { method: 'PATCH', body: JSON.stringify({ active: false, reminder_enabled: false }) }, token).catch(() => {});
await browser.close().catch(() => {});
chrome.kill();
console.log(`\nE2E: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
