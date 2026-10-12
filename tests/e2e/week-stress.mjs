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
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1400,1000', '--remote-debugging-port=9352', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-wk2-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9352');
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
    await tap(page.locator('.mobile-tabs a:has-text("Неделя")')); await page.waitForSelector('.wk-header-panel');
    await page.waitForSelector('.wk-day-card:not(.wk-day-past) .wk-day-task-move', { timeout: 10000 });   // the instant the control exists: a fast thumb
    if (process.env.DELAY) await page.waitForTimeout(Number(process.env.DELAY));
    const mv = page.locator('.wk-day-card:not(.wk-day-past) .wk-day-task-move').first();
    const bb = await mv.boundingBox(); rec.bb = bb && [Math.round(bb.x), Math.round(bb.y), Math.round(bb.width), Math.round(bb.height)]; rec.hit = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? (e.className || e.tagName) : 'none'; }, [bb.x + bb.width / 2, bb.y + bb.height / 2]);
    await tap(mv); rec.after = await page.evaluate(() => ({ menu: !!document.querySelector('.row-context-menu'), url: location.pathname, y: scrollY }));
    const shown = await page.waitForSelector('.row-context-menu', { timeout: 2500 }).then(() => true).catch(() => false);
    rec.menu = shown;
    if (shown) { pass++; await page.keyboard.press('Escape'); await page.waitForTimeout(200); } else fails.push(rec);
  } catch (e) { rec.why = 'exception ' + String(e).slice(0, 120); fails.push(rec); }
}
console.log(`WEEK move-menu ${W}px: ${pass}/${N} scenarios stable`); for (const f of fails.slice(0, 8)) console.log('FAIL', JSON.stringify(f));
await browser.close().catch(() => {}); chrome.kill(); process.exit(pass === N ? 0 : 1);
