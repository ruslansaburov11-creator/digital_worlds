import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const SW = '/Users/797RUS/WebSite/public/sw.js';
const original = readFileSync(SW, 'utf8');
const ORIGIN = 'http://app.localhost:5173';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9335', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-sw-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9335');
const page = await browser.contexts()[0].newPage();
const version = () => page.evaluate(() => new Promise((res) => {
  const h = (e) => { navigator.serviceWorker.removeEventListener('message', h); res(e.data.version); };
  navigator.serviceWorker.addEventListener('message', h);
  navigator.serviceWorker.getRegistration('/').then((r) => r && r.active && r.active.postMessage('version'));
  setTimeout(() => res(null), 4000);
}));
let ok = false;
try {
  await page.goto(ORIGIN + '/login');
  await page.waitForFunction(() => navigator.serviceWorker.getRegistration('/').then((r) => !!(r && r.active)), null, { timeout: 15000 });
  let v1 = null;
  for (let i = 0; i < 10 && !v1; i++) { v1 = await version(); }
  writeFileSync(SW, original.replace(/const VERSION = "[^"]+"/, 'const VERSION = "test-update-2"'));
  await page.reload();
  let v2 = null;
  for (let i = 0; i < 20 && v2 !== 'test-update-2'; i++) { await page.waitForTimeout(700); v2 = await version(); }
  ok = !!v1 && v2 === 'test-update-2' && v1 !== v2;
  console.log((ok ? 'PASS' : 'FAIL') + `  SERVICE WORKER UPDATE: ${v1} -> ${v2} (the new version took over without any user action)`);
} finally {
  writeFileSync(SW, original);
  await browser.close().catch(() => {}); chrome.kill();
}
process.exit(ok ? 0 : 1);
