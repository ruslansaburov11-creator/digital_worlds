// HTTP 429 handling in a real browser. The Auth endpoints are answered with 429 by the test (nothing reaches Supabase): what the person sees,
// that one click = one request (no automatic retries), that the form is locked with a countdown, that a reload does not unlock it.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const ORIGIN = 'http://app.localhost:5173';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1000,900', '--remote-debugging-port=9359', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-rl-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 7000));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9359');
const page = await browser.contexts()[0].newPage();
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const hits = { signup: 0, token: 0, recover: 0 };
let mode = 'cap';
const body = () => mode === 'cap' ? { code: 429, error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' } : mode === 'same' ? { code: 429, error_code: 'over_email_send_rate_limit', msg: 'For security purposes, you can only request this after 42 seconds.' } : { code: 429, error_code: 'over_request_rate_limit', msg: 'Request rate limit reached' };
await page.route('**/auth/v1/signup**', (r) => { hits.signup++; r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify(body()) }); });
await page.route('**/auth/v1/token**', (r) => { hits.token++; r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify(body()) }); });
await page.route('**/auth/v1/recover**', (r) => { hits.recover++; r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify(body()) }); });
const waitIdle = () => page.waitForTimeout(1500);
try {
  // ---------- registration, project e-mail cap
  await page.goto(ORIGIN + '/register'); await page.waitForSelector('#aEmail');
  await page.evaluate(() => sessionStorage.clear());
  await page.fill('#aEmail', 'someone@example.com'); await page.fill('#aPass', 'long-enough-pass-1'); await page.locator('input[type=checkbox]').nth(0).check(); await page.locator('input[type=checkbox]').nth(1).check();
  await page.locator('button.auth-submit').click(); await page.waitForSelector('.form-error'); await waitIdle();
  const msg = await page.locator('.form-error').innerText();
  ok(/Сейчас слишком много запросов на отправку писем/.test(msg) && /10–15 минут/.test(msg) && /@/.test(msg), 'REGISTER 429 (e-mail cap): clear message, how long to wait, how to reach us');
  ok(!/rate limit|429|over_email/i.test(msg), 'no technical text shown');
  ok(hits.signup === 1, `exactly ONE request was sent, no automatic retries (${hits.signup})`);
  const btn = page.locator('button.auth-submit');
  ok(await btn.isDisabled() && /Повторить можно через \d+ с/.test(await btn.innerText()), 'the button is locked and shows a countdown: "' + (await btn.innerText()) + '"');
  const t1 = parseInt((await btn.innerText()).match(/(\d+) с/)[1], 10); await page.waitForTimeout(3200); const t2 = parseInt((await btn.innerText()).match(/(\d+) с/)[1], 10);
  ok(t2 < t1, `the countdown runs (${t1} -> ${t2})`);
  await btn.click({ force: true }).catch(() => {}); await page.locator('form').evaluate((f) => f.requestSubmit()).catch(() => {}); await waitIdle();
  ok(hits.signup === 1, 'clicking / submitting a locked form sends nothing');
  await page.reload(); await page.waitForSelector('button.auth-submit');
  ok(await page.locator('button.auth-submit').isDisabled(), 'a page reload does not unlock the form');
  // unlock when the time is over
  await page.evaluate(() => { sessionStorage.setItem('ld_cooldown_auth_register', String(Date.now() + 1500)); });
  await page.reload(); await page.waitForSelector('button.auth-submit'); await page.waitForTimeout(2600);
  ok(!(await page.locator('button.auth-submit').isDisabled()), 'the form unlocks by itself when the wait is over');
  // ---------- registration, same address too soon
  mode = 'same'; await page.evaluate(() => sessionStorage.clear()); await page.reload(); await page.waitForSelector('#aEmail');
  await page.fill('#aEmail', 'someone@example.com'); await page.fill('#aPass', 'long-enough-pass-1'); await page.locator('input[type=checkbox]').nth(0).check(); await page.locator('input[type=checkbox]').nth(1).check();
  await page.locator('button.auth-submit').click(); await page.waitForSelector('.form-error');
  ok(/через 43 с/.test(await page.locator('.form-error').innerText()), 'REGISTER 429 (same address too soon): "через 43 с", taken from the server wait');
  // ---------- login, per-network limit
  mode = 'rate'; await page.goto(ORIGIN + '/login'); await page.waitForSelector('#aEmail'); await page.evaluate(() => sessionStorage.clear());
  await page.fill('#aEmail', 'someone@example.com'); await page.fill('#aPass', 'whatever-123456'); await page.locator('button.auth-submit').click(); await page.waitForSelector('.form-error');
  ok(/Подождите минуту/.test(await page.locator('.form-error').innerText()) && hits.token === 1, 'LOGIN 429: "Подождите минуту", one request');
  ok(/Повторить можно через/.test(await page.locator('button.auth-submit').innerText()), 'LOGIN: locked with a countdown too');
  // ---------- forgot password: never reveals whether an address has an account
  mode = 'same'; await page.goto(ORIGIN + '/forgot-password'); await page.waitForSelector('#fpEmail'); await page.evaluate(() => sessionStorage.clear());
  await page.fill('#fpEmail', 'someone@example.com'); await page.locator('button.auth-submit').click(); await waitIdle();
  ok(/Если этот адрес зарегистрирован/.test(await page.locator('main').innerText()) && hits.recover === 1, 'FORGOT (same address too soon): the neutral "if registered" answer, no hint that the address exists');
  mode = 'cap'; await page.evaluate(() => sessionStorage.clear()); await page.goto(ORIGIN + '/forgot-password'); await page.waitForSelector('#fpEmail');
  await page.fill('#fpEmail', 'other@example.com'); await page.locator('button.auth-submit').click(); await page.waitForSelector('.form-error');
  ok(/Сейчас слишком много запросов на отправку писем/.test(await page.locator('.form-error').innerText()) && await page.locator('button.auth-submit').isDisabled(), 'FORGOT (e-mail cap): clear message and a locked button');
} catch (e) { fail++; console.log('FAIL  ' + String(e).slice(0, 300)); }
await browser.close().catch(() => {}); chrome.kill();
console.log(`\n429 HANDLING E2E: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
