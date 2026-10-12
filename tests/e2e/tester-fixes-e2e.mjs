// Regression test of the tester findings on STAGING with a real Chrome: task date validation (form + direct API), one error = one message,
// input kept after a failed save, huge amounts in the finance donut.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const SB = '/Users/797RUS/Digital product/supabase';
const env = Object.fromEntries(readFileSync(SB + '/.env', 'utf8').split('\n').filter((l) => /^[A-Za-z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
const token = JSON.parse(qa.value).access_token;
const ORIGIN = 'http://app.localhost:5173';
const rest = async (p, init = {}) => { const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${p}`, { ...init, headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) } }); const t = await r.text(); return { status: r.status, body: t ? JSON.parse(t) : null }; };
const pad = (n) => String(n).padStart(2, '0'); const dayOf = (o) => { const d = new Date(); d.setDate(d.getDate() + o); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };

// ---- direct API: the rules cannot be bypassed
const a1 = await rest('tasks', { method: 'POST', body: JSON.stringify({ title: 'api-past', due_date: dayOf(-5) }) });
ok(a1.status === 400 && /past/.test(JSON.stringify(a1.body)), 'DIRECT API: a deadline in the past is refused by the server (' + a1.status + ')');
const a2 = await rest('tasks', { method: 'POST', body: JSON.stringify({ title: 'api-order', start_date: dayOf(5), due_date: dayOf(2) }) });
ok(a2.status === 400 && /before the start/.test(JSON.stringify(a2.body)), 'DIRECT API: deadline < start is refused by the server');
const a3 = await rest('tasks', { method: 'POST', body: JSON.stringify({ title: 'api-ok-today', due_date: dayOf(0) }) });
ok(a3.status === 201, 'DIRECT API: a deadline today is accepted'); const okId = a3.body?.[0]?.task_id;
const a4 = await rest('tasks', { method: 'POST', body: JSON.stringify({ title: 'api-ok-future', start_date: dayOf(1), due_date: dayOf(9) }) });
ok(a4.status === 201, 'DIRECT API: a future deadline after the start is accepted'); const okId2 = a4.body?.[0]?.task_id;

const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1300,1000', '--remote-debugging-port=9344', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-tf-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9344');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 1000, deviceScaleFactor: 1, mobile: false });
await page.goto(ORIGIN + '/favicon.svg');
await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); localStorage.setItem('ht_theme', 'light'); }, [qa.key, qa.value]);
try {
  await page.goto(ORIGIN + '/tasks'); await page.waitForSelector('.tk-header-panel');
  await page.locator('button:has-text("+ Новая задача")').first().click(); await page.waitForSelector('#tkTitle');
  const save = page.locator('.modal .modal-actions .btn-primary');
  await page.fill('#tkTitle', 'Проверка дат');
  ok(await save.isEnabled(), 'a valid empty-date task can be saved');
  await page.fill('#tkDue', dayOf(-3));
  ok(/Нельзя установить дедлайн в прошлом/.test(await page.locator('#tkDueErr').innerText()) && await save.isDisabled(), 'FORM: a deadline in the past -> message next to the field, Save disabled');
  await page.fill('#tkDue', dayOf(0)); ok((await page.locator('#tkDueErr').count()) === 0 && await save.isEnabled(), 'FORM: a deadline today is valid');
  await page.fill('#tkStart', dayOf(6)); await page.fill('#tkDue', dayOf(2));
  ok(/Дедлайн не может быть раньше даты начала/.test(await page.locator('#tkDueErr').innerText()) && await save.isDisabled(), 'FORM: deadline < start -> "Дедлайн не может быть раньше даты начала."');
  await page.fill('#tkDue', dayOf(10)); ok(await save.isEnabled(), 'FORM: a future deadline after the start is valid');
  await page.fill('#tkStart', '2019-05-05'); ok(/2020/.test(await page.locator('#tkStartErr').innerText()) && await save.isDisabled(), 'FORM: unreasonable bounds (before 2020) are refused');
  await page.fill('#tkStart', ''); await page.fill('#tkDue', '2099-01-01'); ok(/далеко/.test(await page.locator('#tkDueErr').innerText()), 'FORM: more than 10 years ahead is refused');

  // ---- one failed operation = one message; the input is kept
  await page.fill('#tkDue', dayOf(3));
  let hits = 0;
  await page.route('**/rest/v1/tasks*', async (route) => { if (route.request().method() === 'POST') { hits++; await new Promise((r) => setTimeout(r, 500)); return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ code: 'XX000', message: 'boom' }) }); } return route.continue(); });
  for (let i = 0; i < 4; i++) await save.click({ force: true, noWaitAfter: true }).catch(() => {});
  await page.waitForTimeout(1800);
  const toasts = await page.locator('.toast').allInnerTexts();
  ok(hits === 1, `DUPLICATES: four quick clicks send ONE request (${hits})`);
  ok(toasts.length === 1, `DUPLICATES: one failed save shows ONE message (${toasts.length}: ${toasts.join(' | ').slice(0, 80)})`);
  ok((await page.locator('#tkTitle').inputValue()) === 'Проверка дат' && (await page.locator('#tkDue').inputValue()) === dayOf(3), 'INPUT KEPT: the form still holds what the person typed after the error');
  ok(!/boom|XX000/.test(toasts.join(' ')), 'the message is human (no technical text)');
  await page.unroute('**/rest/v1/tasks*');
  // a network failure
  await page.route('**/rest/v1/tasks*', (route) => (route.request().method() === 'POST' ? route.abort('failed') : route.continue()));
  await page.waitForTimeout(4200);                            // the same text may be shown again after a few seconds
  await save.click(); await page.waitForTimeout(1500);
  const t2 = await page.locator('.toast').allInnerTexts();
  ok(t2.length === 1 && /Нет связи/.test(t2[0]), 'NETWORK: a lost connection gets one clear message: ' + t2.join('|').slice(0, 90));
  await page.unroute('**/rest/v1/tasks*');
  await page.keyboard.press('Escape');

  // ---- an old overdue task can still be edited (title) without touching dates
  // (created through the service-side tests; here: edit one of today's tasks)
  // ---- finance: huge amount keeps the donut readable
  const cats = (await rest('finance_categories?select=name,type&type=eq.expense&limit=1')).body;
  const big = await rest('finance_transactions', { method: 'POST', body: JSON.stringify({ tx_date: dayOf(0), type: 'expense', amount: 2000000000, category: cats[0].name, description: 'huge' }) });
  ok(big.status === 201, 'a 2 000 000 000 expense is stored');
  const bigId = big.body?.[0]?.transaction_id;
  for (const w of [1280, 375, 320]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 1000, deviceScaleFactor: 1, mobile: w < 700 });
    await page.goto(ORIGIN + '/finance'); await page.waitForSelector('.fn-donut-col', { timeout: 20000 }); await page.waitForTimeout(1800);
    const info = await page.evaluate(() => { const wrap = document.querySelector('.donut-wrap').getBoundingClientRect(); const m = document.querySelector('.dc-main').getBoundingClientRect(); const t = document.querySelector('.fn-donut-total-value'); return { main: document.querySelector('.dc-main').textContent, inside: m.left >= wrap.left && m.right <= wrap.right && m.top >= wrap.top && m.bottom <= wrap.bottom, total: t.textContent, totalFits: t.getBoundingClientRect().right <= document.querySelector('.fn-donut-col').getBoundingClientRect().right + 1, page: document.documentElement.scrollWidth }; });
    ok(/^\d+(,\d)?%\+?$/.test(info.main) && info.inside, `${w}px: the donut centre shows "${info.main}" fully inside the circle`);
    ok(/2 000 \d{3} \d{3}/.test(info.total) && info.totalFits && info.page <= w + 1, `${w}px: the exact total "${info.total}" is shown under the donut without overflow`);
  }
  await rest(`finance_transactions?transaction_id=eq.${bigId}`, { method: 'DELETE' });
} finally {
  for (const id of [okId, okId2]) if (id) await rest(`tasks?task_id=eq.${id}`, { method: 'DELETE' });
  await browser.close().catch(() => {}); chrome.kill();
}
console.log(`\nTESTER FIXES E2E: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
