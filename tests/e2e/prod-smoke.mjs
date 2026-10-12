// PRODUCTION-SAFE smoke test in a real Chrome against https://app.ruslanvale.com (the local resolver cannot see the new subdomain,
// so the browser is told its address). A throw-away account is created and DELETED again; nothing is bought, nothing else is touched.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
const SB = '/Users/797RUS/Digital product/supabase';
const { createClient } = await import(SB + '/node_modules/@supabase/supabase-js/dist/index.mjs');
const env = Object.fromEntries(readFileSync(SB + '/.env.production', 'utf8').split('\n').filter((l) => /^[A-Za-z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const APP = 'https://app.ruslanvale.com';
const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const anon = () => createClient(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const email = `ld-smoke-${randomBytes(3).toString('hex')}@example.com`; const OLD = 'smoke-old-password-1', NEW = 'smoke-new-password-2';
const created = await admin.auth.admin.createUser({ email, password: OLD, email_confirm: true }); if (created.error) throw created.error;
const authId = created.data.user.id;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1200,1000', '--remote-debugging-port=9346', '--host-resolver-rules=MAP app.ruslanvale.com 76.76.21.21', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-ps-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9346');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
const view = (w, mobile = false) => cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 2, mobile });
try {
  await view(1280);
  await page.goto(APP + '/login'); await page.waitForSelector('#aEmail', { timeout: 25000 });
  ok((await page.title()) === 'Life Dashboard', 'PRODUCTION: app.ruslanvale.com/login opens over HTTPS in a real browser');
  ok((await page.locator('a:has-text("Забыли пароль?")').count()) === 1, 'PRODUCTION: "Забыли пароль?" is on the sign-in form');
  await cdp.send('Page.enable');
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration('/').then((r) => !!(r && r.active)), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const inst = await cdp.send('Page.getInstallabilityErrors');
  ok(inst.installabilityErrors.length === 0, 'PRODUCTION PWA: installable (no installability errors)');
  // forgot password: generic answer
  await page.goto(APP + '/forgot-password'); await page.waitForSelector('#fpEmail');
  await page.fill('#fpEmail', 'nobody-' + randomBytes(3).toString('hex') + '@example.com');
  await page.locator('button:has-text("Отправить ссылку")').click();
  await page.waitForSelector('text=Если этот адрес зарегистрирован', { timeout: 15000 });
  ok(true, 'PRODUCTION: an unknown address gets the neutral confirmation (no account is revealed)');
  // real login in Production with the throw-away account (no purchase, so modules stay locked)
  await page.goto(APP + '/login'); await page.waitForSelector('#aEmail');
  await page.fill('#aEmail', email); await page.fill('#aPass', OLD);
  await page.locator('button.auth-submit').click();
  await page.waitForURL('**/habits', { timeout: 20000 });
  await page.waitForSelector('.app-locked-panel, .habit-grid', { timeout: 20000 });
  ok(/Привычки — модуль недоступен/.test(await page.locator('main').innerText()), 'PRODUCTION LOGIN: sign-in works, an account without a purchase sees the locked module (no free access)');
  await view(375, true); await page.reload(); await page.waitForSelector('.mobile-tabs');
  ok((await page.locator('.mobile-tabs a').count()) === 6 && await page.evaluate(() => document.documentElement.scrollWidth <= 375), 'PRODUCTION MOBILE 375: bottom tab bar, no sideways scroll');
  await view(1280);
  // recovery link on the production domain
  const l = await admin.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo: APP + '/reset-password' } }); if (l.error) throw l.error;
  await page.evaluate(() => localStorage.clear());
  await page.goto(l.data.properties.action_link);
  await page.waitForSelector('#rpPw', { timeout: 25000 });
  ok(page.url().startsWith(APP + '/reset-password'), 'PRODUCTION RECOVERY: the e-mail link lands on app.ruslanvale.com/reset-password (redirect URL is allowed)');
  await page.fill('#rpPw', NEW); await page.fill('#rpPw2', NEW);
  await page.locator('button:has-text("Сохранить пароль")').click();
  await page.waitForSelector('text=ПАРОЛЬ ИЗМЕНЁН', { timeout: 20000 });
  await page.waitForURL('**/habits', { timeout: 10000 });
  ok(!(await anon().auth.signInWithPassword({ email, password: NEW })).error && !!(await anon().auth.signInWithPassword({ email, password: OLD })).error, 'PRODUCTION RECOVERY: new password works, old one does not');
  await page.evaluate(() => localStorage.clear());
  await page.goto(l.data.properties.action_link);
  await page.waitForSelector('text=ССЫЛКА НЕ РАБОТАЕТ', { timeout: 20000 });
  ok(true, 'PRODUCTION RECOVERY: the link cannot be used twice');
} finally {
  await admin.auth.admin.deleteUser(authId).catch(() => {});
  const left = (await admin.from('profiles').select('user_id').eq('email', email)).data || [];
  ok(left.length === 0, 'CLEANUP: the throw-away account is gone from Production');
  await browser.close().catch(() => {}); chrome.kill();
}
console.log(`\nPRODUCTION SMOKE: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
