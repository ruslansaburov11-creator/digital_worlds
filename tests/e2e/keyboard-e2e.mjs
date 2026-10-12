// On-screen keyboard (phones): the bottom tab bar steps aside while a text field is focused and returns afterwards.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
const ORIGIN = 'http://app.localhost:5173';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1000,900', '--remote-debugging-port=9350', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-kb-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 6000));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9350');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
await page.goto(ORIGIN + '/favicon.svg');
await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); }, [qa.key, qa.value]);
const shown = () => page.locator('.mobile-tabs').evaluate((e) => getComputedStyle(e).display !== 'none');
for (const W of [320, 375, 430]) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: 700, deviceScaleFactor: 2, mobile: true });
  await page.goto(ORIGIN + '/tasks'); await page.waitForSelector('.tk-search-input'); await page.waitForTimeout(600);
  ok(await shown(), `${W}: the bottom bar is visible normally`);
  await page.locator('.tk-search-input').focus();
  await page.waitForTimeout(150);
  ok(!(await shown()), `${W}: while a field is focused (keyboard up) the bar is hidden, so it cannot cover the field`);
  await page.locator('.tk-search-input').blur(); await page.waitForTimeout(200);
  ok(await shown(), `${W}: after leaving the field the bar returns`);
}

// a focused field that is REMOVED from the page (a dialog closed with Escape) must not leave the bar hidden
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 375, height: 700, deviceScaleFactor: 2, mobile: true });
await page.goto(ORIGIN + '/tasks'); await page.waitForSelector('button:has-text("+ Новая задача")');
await page.locator('button:has-text("+ Новая задача")').first().click(); await page.waitForSelector('#tkTitle');
await page.locator('#tkTitle').focus(); await page.waitForTimeout(200);
ok(!(await shown()), 'dialog field focused: the bar is hidden');
await page.keyboard.press('Escape'); await page.waitForTimeout(400);
ok(await shown(), 'dialog closed while a field had focus: the bar is back (no stuck state)');
await page.locator('button:has-text("+ Новая задача")').first().click(); await page.waitForSelector('#tkTitle'); await page.locator('#tkTitle').focus();
await page.goto(ORIGIN + '/finance'); await page.waitForSelector('.mobile-tabs'); await page.waitForTimeout(300);
ok(await shown(), 'navigating away while a field had focus: the bar is visible on the next page');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await page.goto(ORIGIN + '/tasks'); await page.waitForSelector('.tk-search-input'); await page.locator('.tk-search-input').focus();
ok((await page.locator('.mobile-tabs').count()) === 0 || !(await shown()), 'desktop: no bottom bar either way (unchanged)');
await browser.close().catch(() => {}); chrome.kill();
console.log(`\nKEYBOARD: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
