// PRODUCTION funnel, read-only: Landing -> product card -> "Купить" hands over to the app -> an anonymous visitor lands on the registration
// form with the purchase remembered (nothing is created, nobody is charged, no payment page is opened).
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--window-size=1280,1000', '--remote-debugging-port=9349', '--host-resolver-rules=MAP app.ruslanvale.com 76.76.21.21', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-pf-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 8000));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9349');
const page = await browser.contexts()[0].newPage();
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
const visited = []; page.on('framenavigated', (f) => { if (f === page.mainFrame()) visited.push(f.url()); });
try {
  await page.goto('https://ruslanvale.com/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.product-card, [class*=product]', { timeout: 30000 });
  await page.evaluate(() => document.querySelector('#products, [id*=product]')?.scrollIntoView());
  await page.waitForTimeout(2500);
  const cards = await page.locator('.product-card').count();
  ok(cards === 7, `LANDING: ${cards} product cards on the site`);
  const buyButtons = page.locator('.product-card button:has-text("Купить")');
  const n = await buyButtons.count();
  ok(n === 7, `LANDING: ${n} of 7 cards have an active "Купить" button (sales are on)`);
  const prices = (await page.locator('.product-card').allInnerTexts()).map((t) => (t.match(/(\d[\d\s ]*)\s*(₽|RUB)/) || [])[1]?.replace(/\D/g, '')).join(',');
  console.log('INFO  card prices (in page order): ' + prices);
  await buyButtons.first().scrollIntoViewIfNeeded();
  await buyButtons.first().click();
  await page.waitForURL(/app\.ruslanvale\.com\//, { timeout: 30000 });
  await page.waitForSelector('.auth-card', { timeout: 30000 });
  await page.waitForTimeout(1200);
  const u = new URL(page.url());
  ok(u.hostname === 'app.ruslanvale.com' && /^\/(register|login)$/.test(u.pathname) && /buy%3A|buy:/.test(u.search), 'CHECKOUT START: an anonymous visitor is sent to sign-up with the purchase remembered (' + u.pathname + ')');
  ok(!visited.some((v) => /payform|prodamus/i.test(v)), 'no payment page was opened for an anonymous visitor');
  const consent = await page.locator('input[type=checkbox]').count();
  ok(consent >= 2, 'the registration form has the two separate consent checkboxes');
  ok((await page.locator('a[href*="legal/offer"], a[href*="legal/privacy"]').count()) >= 2, 'offer and privacy links are on the form');
} catch (e) { fail++; console.log('FAIL  ' + String(e).slice(0, 300)); }
await browser.close().catch(() => {}); chrome.kill();
console.log(`\nPRODUCTION FUNNEL: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
