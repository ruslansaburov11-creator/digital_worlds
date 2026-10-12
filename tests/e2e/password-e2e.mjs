// End-to-end test of password recovery on STAGING (Supabase Auth), in a real Chrome. Recovery links are made with the admin API
// (no e-mail is sent), the rest is what a person does: open the link, set a password, old password stops working, link is single use.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
const SB = '/Users/797RUS/Digital product/supabase';
const { createClient } = await import(SB + '/node_modules/@supabase/supabase-js/dist/index.mjs');
const env = Object.fromEntries(readFileSync(SB + '/.env', 'utf8').split('\n').filter((l) => /^[A-Za-z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const ORIGIN = 'http://app.localhost:5173';
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const anon = () => createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const email = `ld-qa-${randomBytes(3).toString('hex')}-pw@example.com`;
const OLD = 'old-password-1234', NEW = 'brand-new-password-5678';
const created = await admin.auth.admin.createUser({ email, password: OLD, email_confirm: true });
if (created.error) throw created.error;
const authId = created.data.user.id;
const link = async () => { const r = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo: ORIGIN + '/reset-password' } }); if (r.error) throw r.error; return r.data.properties.action_link; };

const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1200,1000', '--remote-debugging-port=9339', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-pw-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9339');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
const view = (w) => cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 800, deviceScaleFactor: 2, mobile: w < 700 });
const body = () => page.locator('main').innerText();
try {
  await view(1280);
  // a second session that exists BEFORE the reset (another device)
  const other = anon(); const so = await other.auth.signInWithPassword({ email, password: OLD }); ok(!so.error, 'the account signs in with the old password');

  // ---- request: the form never reveals whether an address has an account
  await page.goto(ORIGIN + '/login');
  await page.waitForSelector('#aEmail');
  ok((await page.locator('a:has-text("Забыли пароль?")').count()) === 1, 'LOGIN: "Забыли пароль?" is on the sign-in form');
  await page.locator('a:has-text("Забыли пароль?")').click();
  await page.waitForSelector('#fpEmail');
  await page.fill('#fpEmail', 'nobody-' + randomBytes(3).toString('hex') + '@example.com');
  await page.locator('button:has-text("Отправить ссылку")').click();
  await page.waitForSelector('text=Если этот адрес зарегистрирован');
  const unknownText = await body();
  const api = await anon().auth.resetPasswordForEmail('nobody-' + randomBytes(3).toString('hex') + '@example.com', { redirectTo: ORIGIN + '/reset-password' });
  ok(!api.error, 'REQUEST: an unknown address gets no error from Supabase (nothing to enumerate)');
  await page.goto(ORIGIN + '/forgot-password?email=' + encodeURIComponent(email));
  await page.waitForSelector('#fpEmail');
  await page.locator('button:has-text("Отправить ссылку")').click();
  await page.waitForSelector('text=Если этот адрес зарегистрирован');
  const knownText = await body();
  ok(unknownText.replace(/\d+ с/, 'N с') === knownText.replace(/\d+ с/, 'N с'), 'REQUEST: the screen is identical for a known and an unknown address');
  await view(375); await page.screenshot({ path: '/tmp/pw-forgot-m375.png' }); await view(1280);

  // ---- reset with a real recovery link
  const a = await link();
  await page.goto(a);
  await page.waitForSelector('#rpPw', { timeout: 20000 });
  ok(/\/reset-password/.test(page.url()), 'the e-mail link opens the new-password screen on app.ruslanvale.com');
  const submit = page.locator('button:has-text("Сохранить пароль")');
  ok(await submit.isDisabled(), 'the save button is disabled while the form is empty');
  await page.fill('#rpPw', 'short');
  ok(/не меньше 10/.test(await body()) && await submit.isDisabled(), 'POLICY: a password shorter than 10 is explained next to the field and cannot be sent');
  await page.fill('#rpPw', NEW); await page.fill('#rpPw2', NEW + 'x');
  ok(/Пароли не совпадают/.test(await body()) && await submit.isDisabled(), 'a mismatching confirmation is explained and blocks saving');
  await view(375); await page.screenshot({ path: '/tmp/pw-reset-m375.png' }); await view(1280);
  await page.fill('#rpPw2', NEW);
  ok(await submit.isEnabled(), 'a valid password enables the button');
  await submit.click();
  await page.waitForSelector('text=ПАРОЛЬ ИЗМЕНЁН', { timeout: 15000 });
  await page.waitForURL('**/habits', { timeout: 10000 });
  ok(true, 'RESET: password changed, the person is taken into the app');
  const oldTry = await anon().auth.signInWithPassword({ email, password: OLD });
  ok(!!oldTry.error, 'AFTER RESET: the old password no longer works');
  const newTry = await anon().auth.signInWithPassword({ email, password: NEW });
  ok(!newTry.error, 'AFTER RESET: the new password works');
  const refreshed = await other.auth.refreshSession();
  ok(!!refreshed.error, 'AFTER RESET: another device (older session) is signed out');

  // ---- the link is single use / expired / forged
  await page.evaluate(() => localStorage.clear());
  await page.goto(a);
  await page.waitForSelector('text=ССЫЛКА НЕ РАБОТАЕТ', { timeout: 15000 });
  ok(true, 'REUSE: the same link a second time shows "ссылка не работает" with a way to request a new one');
  ok((await page.locator('a:has-text("Запросить новую ссылку")').count()) === 1, '…and the request-a-new-link button');
  await page.goto(`${env.SUPABASE_URL}/auth/v1/verify?token=deadbeefdeadbeef&type=recovery&redirect_to=${encodeURIComponent(ORIGIN + '/reset-password')}`);
  await page.waitForSelector('text=ССЫЛКА НЕ РАБОТАЕТ', { timeout: 15000 });
  ok(true, 'EXPIRED / FORGED: a bad token shows the same clear message');
  await page.goto(ORIGIN + '/reset-password');
  await page.waitForSelector('text=ССЫЛКА НЕ РАБОТАЕТ');
  ok(true, 'opening /reset-password without a link shows the message (no form to abuse)');

  // ---- server side: the policy cannot be bypassed from the client
  const direct = anon(); await direct.auth.signInWithPassword({ email, password: NEW });
  const weak = await direct.auth.updateUser({ password: 'short' });
  ok(!!weak.error && /password/i.test(weak.error.message), 'SERVER: a too short password is refused by Supabase itself (' + (weak.error && weak.error.message.slice(0, 50)) + ')');
  const same = await direct.auth.updateUser({ password: NEW });
  ok(!!same.error, 'SERVER: the same password is refused');
} finally {
  await admin.auth.admin.deleteUser(authId).catch(() => {});
  await browser.close().catch(() => {}); chrome.kill();
}
console.log(`\nPASSWORD E2E: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
