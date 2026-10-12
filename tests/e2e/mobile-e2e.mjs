// The main actions of the app on a PHONE (touch events, 320/375/390/430 px, Staging demo account): mark a habit, create a task, TODAY,
// move a task in WEEK, add an expense, ANALYTICS, notification settings, module switching. No zooming, no sideways scrolling.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
const ORIGIN = 'http://app.localhost:5173';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1400,1000', '--remote-debugging-port=9342', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-mo-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9342');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
await page.goto(ORIGIN + '/favicon.svg');
await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); localStorage.setItem('ht_theme', 'light'); }, [qa.key, qa.value]);
const tap = async (loc) => { await loc.evaluate((e) => e.scrollIntoView({ block: 'center' })); /* like a thumb: bring it clear of the fixed bottom bar */ const b = await loc.boundingBox(); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const noSideScroll = (W) => page.evaluate((w) => document.documentElement.scrollWidth <= w + 1 && (window.visualViewport ? window.visualViewport.scale === 1 : true), W);
const inView = async (loc, W) => { const b = await loc.boundingBox(); return !!b && b.x >= -0.5 && b.x + b.width <= W + 0.5; };
const toast = (txt) => page.waitForSelector(`.toast:has-text("${txt}")`, { timeout: 8000 }).then(() => true).catch(() => false);
for (const W of [320, 375, 390, 430]) {
  console.log(`--- ${W}px`);
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: 800, deviceScaleFactor: 2, mobile: true });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  // 1. habit
  await page.goto(ORIGIN + '/habits'); await page.waitForSelector('.habit-grid'); await page.waitForTimeout(1200);
  ok(await noSideScroll(W), `${W}: HABITS has no sideways page scroll, no zoom`);
  const row = page.locator('.habit-row').first();
  const today = new Date().getDate();
  const cell = row.locator('.day-cell').nth(today - 1);
  ok(await inView(cell, W), `${W}: the grid opens with TODAY in view (no hunting for the column)`);
  const wasDone = (await cell.getAttribute('class')).includes('done');
  await tap(cell); await page.waitForTimeout(900);
  ok(((await cell.getAttribute('class')).includes('done')) !== wasDone, `${W}: a habit is marked with one tap`);
  const nameBox = await row.locator('.cell-habit').boundingBox();
  ok(nameBox && nameBox.x >= 0 && nameBox.x < 60, `${W}: the habit name stays visible (sticky column)`);
  const cb = await cell.boundingBox(); ok(cb.width >= 30, `${W}: a habit cell is ${Math.round(cb.width)}px wide (finger size)`);
  await tap(cell); await page.waitForTimeout(800);
  // 2. module switching with the bottom bar (one thumb)
  const tabs = page.locator('.mobile-tabs a');
  ok((await tabs.count()) === 6 && await page.locator('.mobile-tabs').isVisible(), `${W}: the bottom tab bar shows the six modules`);
  const tb = await page.locator('.mobile-tabs').boundingBox(); ok(Math.abs(tb.y + tb.height - 800) < 2, `${W}: the bar sits at the bottom edge`);
  const wanted = ['/today', '/tasks', '/finance', '/week', '/analytics', '/habits'];
  const labels = ['Сегодня', 'Задачи', 'Финансы', 'Неделя', 'Аналитика', 'Привычки'];
  let allOk = true;
  for (let i = 0; i < wanted.length; i++) { await tap(page.locator(`.mobile-tabs a:has-text("${labels[i]}")`)); await page.waitForTimeout(700); if (new URL(page.url()).pathname !== wanted[i]) allOk = false; }
  ok(allOk, `${W}: switching between all 6 modules works from the bottom bar`);
  // 3. create a task (modal scrolls, Save reachable, 16px inputs)
  await tap(page.locator('.mobile-tabs a:has-text("Задачи")')); await page.waitForSelector('.tk-header-panel');
  await tap(page.locator('button:has-text("+ Новая задача")').first());
  await page.waitForSelector('#tkTitle');
  const fs = await page.locator('#tkTitle').evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  ok(fs >= 16, `${W}: inputs are ${fs}px (iOS will not zoom the page)`);
  const title = 'Мобильный тест ' + Date.now();
  await page.fill('#tkTitle', title);
  const save = page.locator('.modal .modal-actions .btn-primary');
  const sb = await save.boundingBox();
  ok(sb && sb.y + sb.height <= 800 && sb.x >= 0 && sb.x + sb.width <= W, `${W}: the Save button is on screen without scrolling the form`);
  await tap(save);
  ok(await toast('Сохранено'), `${W}: a task is created`);
  await page.waitForTimeout(800);
  // 4. invalid dates: message next to the field, button disabled
  await tap(page.locator('button:has-text("+ Новая задача")').first()); await page.waitForSelector('#tkTitle');
  await page.fill('#tkTitle', 'Проверка дат'); await page.fill('#tkStart', '2030-05-10'); await page.fill('#tkDue', '2030-05-01');
  ok(/раньше даты начала/.test(await page.locator('#tkDueErr').innerText()) && await page.locator('.modal .modal-actions .btn-primary').isDisabled(), `${W}: deadline < start is explained next to the field and Save is disabled`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // 5. TODAY
  await tap(page.locator('.mobile-tabs a:has-text("Сегодня")')); await page.waitForSelector('.td-header-panel');
  ok(await noSideScroll(W) && await page.locator('.td-kpi-card').first().isVisible(), `${W}: TODAY fits the screen`);
  const rowCheck = page.locator('.td-row .tk-check').first();
  await rowCheck.waitFor({ timeout: 8000 });   // the demo account has rows: waiting here means the check below can never be silently skipped
  { const before = (await rowCheck.getAttribute('class')).includes('tk-checked'); await tap(rowCheck); await page.waitForTimeout(800); ok((await rowCheck.getAttribute('class')).includes('tk-checked') !== before, `${W}: a habit/task is checked on TODAY with one tap`); await tap(rowCheck); await page.waitForTimeout(600); }
  // 6. WEEK: move a task to another day
  await tap(page.locator('.mobile-tabs a:has-text("Неделя")')); await page.waitForSelector('.wk-header-panel'); await page.waitForTimeout(800);
  ok(await noSideScroll(W), `${W}: WEEK is a vertical list of days (no sideways scrolling)`);
  await page.waitForSelector('.wk-day-card:not(.wk-day-past) .wk-day-task-move', { timeout: 10000 }).catch(() => {});   // data may arrive a little later than the page
  const mv = page.locator('.wk-day-card:not(.wk-day-past) .wk-day-task-move').first();
  if (await mv.count()) {
    await tap(mv); await page.waitForSelector('.row-context-menu');
    const targets = page.locator('.row-context-menu button:not([disabled])');
    ok((await targets.count()) >= 1, `${W}: the move menu offers days (past days are disabled)`);
    const mb = await targets.first().boundingBox(); ok(mb.height >= 40 && mb.x >= 0 && mb.x + mb.width <= W, `${W}: menu items are ${Math.round(mb.height)}px high and on screen`);
    await tap(targets.first());
    ok(await toast('перенесена'), `${W}: a task is moved to another day`);
  } else ok(false, `${W}: no movable task found in WEEK`);
  // 7. FINANCE: add an expense
  await tap(page.locator('.mobile-tabs a:has-text("Финансы")')); await page.waitForSelector('.fn-header-panel');
  ok(await noSideScroll(W), `${W}: FINANCE fits the screen`);
  await tap(page.locator('button:has-text("+ Новая операция")').first()); await page.waitForSelector('#fnAmount');
  await page.fill('#fnAmount', '123'); await page.fill('#fnDesc', 'Мобильный расход');
  await tap(page.locator('.modal .modal-actions .btn-primary'));
  ok(await toast('Операция добавлена'), `${W}: an expense is added`);
  // 8. ANALYTICS
  await tap(page.locator('.mobile-tabs a:has-text("Аналитика")')); await page.waitForSelector('.an-kpi-card'); await page.waitForTimeout(800);
  ok(await noSideScroll(W) && await page.locator('.an-kpi-card').first().isVisible(), `${W}: ANALYTICS opens and fits`);
  // 9. notification settings
  await page.goto(ORIGIN + '/account'); await page.waitForSelector('.nc-panel'); await page.waitForTimeout(1200);
  await tap(page.locator('.check-line:has-text("Утренняя сводка") input'));
  await page.waitForSelector('#ncMt');
  ok(await noSideScroll(W) && await inView(page.locator('#ncMt'), W), `${W}: notification settings open and the time field fits`);
}
await browser.close().catch(() => {}); chrome.kill();
console.log(`\nMOBILE E2E: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
