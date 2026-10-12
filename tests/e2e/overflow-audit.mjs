// Targeted audit of numeric widgets / long names: loads every module with EXTREME data (Staging account) at 320/375/390/430/1280 px
// and reports text that spills out of its card, page-level horizontal scroll and clipped text. Screenshots on request (SHOTS=1).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
const ORIGIN = 'http://app.localhost:5173';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1400,1000', '--remote-debugging-port=9340', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-ov-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9340');
const page = await browser.contexts()[0].newPage();
const cdp = await page.context().newCDPSession(page);
await page.goto(ORIGIN + '/favicon.svg');
await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('ld_notify_prompt_dismissed', String(Date.now())); localStorage.setItem('ht_theme', 'light'); }, [qa.key, qa.value]);
const ROUTES = (process.env.ROUTES || '/habits,/tasks,/today,/week,/finance,/analytics,/account').split(',');
const WIDTHS = (process.env.WIDTHS || '320,375,390,430,1280').split(',').map(Number);
const audit = (vw) => {
  const out = [];
  if (document.documentElement.scrollWidth > vw + 1) out.push(`PAGE scrolls horizontally: ${document.documentElement.scrollWidth} > ${vw}`);
  const scrollers = '.grid-scroll,.tk-list-scroll,.wk-habits-table,.main-nav,.modal,.toast-container,.row-context-menu,.fn-tx-list,.wk-day-grid';
  const sel = (el) => (el.id ? '#' + el.id : '') + '.' + [...el.classList].slice(0, 2).join('.');
  const seen = new Set();
  document.querySelectorAll('.dashboard *').forEach((el) => {
    if (el.closest(scrollers)) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || el.tagName === 'CANVAS' || el.tagName === 'svg') return;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const panel = el.closest('.panel,.tk-kpi-card,.fn-kpi-card,.td-kpi-card,.wk-kpi-card,.an-kpi-card,.kpi-card,.wk-day-card,.td-row,.tk-task-row,.fn-cat-budget-row,.donut-wrap');
    let msg = null;
    if (hasText && panel && panel !== el) { const pr = panel.getBoundingClientRect(); if (r.right > pr.right + 1 || r.left < pr.left - 1) msg = `text spills out of ${sel(panel)} by ${Math.round(Math.max(r.right - pr.right, pr.left - r.left))}px`; }
    if (!msg && hasText && el.scrollWidth > el.clientWidth + 1 && cs.overflowX === 'visible' && el.clientWidth > 0 && (() => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().width > el.clientWidth + 1; })()) msg = `text wider than its box (${el.scrollWidth} > ${el.clientWidth})`;
    if (!msg && hasText && r.right > vw + 1) msg = `text beyond the screen edge (${Math.round(r.right)} > ${vw})`;
    if (msg) { const k = sel(el) + msg.slice(0, 18); if (!seen.has(k)) { seen.add(k); out.push(`${sel(el)} "${el.textContent.trim().slice(0, 28)}": ${msg}`); } }
  });
  // any box (not only text) that reaches beyond the screen
  const wide = []; document.querySelectorAll('.dashboard *').forEach((el) => { if (el.closest(scrollers)) return; const r = el.getBoundingClientRect(); if (r.width && r.right > vw + 1 && getComputedStyle(el).display !== 'none') wide.push([Math.round(r.right), sel(el) + ' <' + el.tagName.toLowerCase() + '> w=' + Math.round(r.width)]); });
  wide.sort((a, b) => b[0] - a[0]).slice(0, 4).forEach((x) => out.push('box beyond edge: ' + x[1] + ' right=' + x[0]));
  // the donut centre must show its percentage inside the circle
  document.querySelectorAll('.donut-wrap').forEach((w) => { const c = w.querySelector('.donut-center'); if (!c) return; const wr = w.getBoundingClientRect(); const m = c.querySelector('.dc-main'); const tx = m ? m.getBoundingClientRect() : null; if (tx && (tx.left < wr.left || tx.right > wr.right)) out.push('donut centre text outside the circle'); if (c.querySelector('.dc-main') === null && c.textContent.length > 8) out.push('donut centre holds long text'); });
  return out;
};
let total = 0;
for (const w of WIDTHS) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 700 });
  for (const route of ROUTES) {
    await page.goto(ORIGIN + route);
    await page.waitForSelector('.dashboard-content, .auth-card', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    const issues = await page.evaluate(audit, w);
    total += issues.length;
    console.log(`${String(w).padStart(4)}px ${route.padEnd(11)} ${issues.length ? issues.length + ' issue(s)' : 'ok'}`);
    for (const i of issues.slice(0, 12)) console.log('        - ' + i);
    if (process.env.SHOTS) await page.screenshot({ path: `/tmp/audit-${route.slice(1)}-${w}.png`, fullPage: false });
  }
}
await browser.close().catch(() => {}); chrome.kill();
console.log('TOTAL ISSUES: ' + total); process.exit(0);
