// 100 repeated TODAY tap scenarios at 320 px (touch events, real Chrome): open TODAY via the bottom bar, tap the first check, expect the
// state to flip and STAY flipped, tap again to restore. Records WHY a scenario fails (what was under the finger, did data move after).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const N = Number(process.env.N || 100), W = Number(process.env.W || 320), WAIT = process.env.EARLY === '1';
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
const ORIGIN = 'http://app.localhost:5173';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1400,1000', '--remote-debugging-port=9347', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-t3-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9347');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
await page.goto(ORIGIN + '/favicon.svg');
await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); localStorage.setItem('ht_theme', 'light'); }, [qa.key, qa.value]);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: 800, deviceScaleFactor: 2, mobile: true });
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const tapXY = async (x, y) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); };
const tap = async (loc) => { await loc.evaluate((e) => e.scrollIntoView({ block: 'center' })); /* like a thumb: bring it clear of the fixed bottom bar */ const b = await loc.boundingBox(); await tapXY(b.x + b.width / 2, b.y + b.height / 2); };
const state = () => page.evaluate(() => [...document.querySelectorAll('.td-row .tk-check')].slice(0, 3).map((e) => e.classList.contains('tk-checked')));
let pass = 0; const fails = [];
for (let i = 1; i <= N; i++) {
  const rec = { i };
  try {
    await page.goto(ORIGIN + '/habits'); await page.waitForSelector('.habit-grid');
    await tap(page.locator('.mobile-tabs a:has-text("Сегодня")')); await page.waitForSelector('.td-header-panel');
    if (!WAIT) await page.waitForSelector('.td-row .tk-check', { timeout: 8000 });   // EARLY=1 skips the wait → how a fast thumb behaves
    await page.waitForSelector('.td-row .tk-check', { timeout: 8000 });
    const check = page.locator('.td-row .tk-check').first();
    await check.scrollIntoViewIfNeeded();
    const b = await check.boundingBox(); const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    rec.hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.closest('.tk-check') ? 'check' : e.className || e.tagName) : 'none'; }, [cx, cy]);
    rec.size = [Math.round(b.width), Math.round(b.height)];
    const before = (await state())[0];
    await tapXY(cx, cy);
    await page.waitForTimeout(1500);
    const after = (await state())[0]; rec.before = before; rec.after = after;
    if (after === before) { rec.why = 'no change (or reverted by a stale reload)'; fails.push(rec); }
    else { pass++; await tap(page.locator('.td-row .tk-check').first()); await page.waitForTimeout(900); }
  } catch (e) { rec.why = 'exception ' + String(e).slice(0, 120); fails.push(rec); }
}
console.log(`TODAY ${W}px: ${pass}/${N} scenarios stable`); for (const f of fails.slice(0, 8)) console.log('FAIL', JSON.stringify(f));
await browser.close().catch(() => {}); chrome.kill(); process.exit(pass === N ? 0 : 1);
