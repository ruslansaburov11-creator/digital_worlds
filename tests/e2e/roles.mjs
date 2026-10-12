import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
const ORIGIN = 'http://app.localhost:5173';
const SP = '/private/tmp/claude-503/-Users-797RUS-Digital-product/2928adfd-8129-4a13-bced-6df67e962c22/scratchpad/';
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=9336', `--user-data-dir=${mkdtempSync(path.join(tmpdir(), 'ld-r-'))}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 3500));
const browser = await chromium.connectOverCDP('http://127.0.0.1:9336');
const cdp = await browser.newBrowserCDPSession();
await cdp.send('Browser.setPermission', { permission: { name: 'notifications' }, setting: 'prompt', origin: ORIGIN });
const page = await browser.contexts()[0].newPage();
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS  ' : 'FAIL  ') + m); };
for (const who of ['none', 'tasksonly']) {
  execFileSync('node', [SP + 'ui-session2.mjs', who], { cwd: '/Users/797RUS/Digital product/supabase', stdio: 'ignore' });
  const qa = JSON.parse(readFileSync('/Users/797RUS/WebSite/public/__qa.json', 'utf8'));
  await page.goto(ORIGIN + '/login');
  await page.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.removeItem('ld_notify_prompt_dismissed'); }, [qa.key, qa.value]);
  await page.goto(ORIGIN + '/habits'); await page.waitForTimeout(3500);
  const banner = await page.locator('.notify-prompt').count();
  await page.goto(ORIGIN + '/account'); await page.waitForSelector('.nc-panel'); await page.waitForTimeout(1200);
  const txt = await page.locator('.nc-panel').innerText();
  if (who === 'none') {
    ok(banner === 0, 'NO ENTITLEMENT: no invitation banner (nothing to remind about)');
    ok(/откройте модуль «Привычки» или «Задачи»/.test(txt), 'NO ENTITLEMENT: the centre says digests need a module');
  } else {
    await page.goto(ORIGIN + '/tasks'); await page.waitForSelector('.tk-list-panel, .tk-header-panel'); await page.waitForTimeout(1500);
    ok((await page.locator('.notify-prompt').count()) === 1, 'ONE MODULE (TASKS): the invitation is shown');
    await page.locator('button:has-text("+ Новая задача")').first().click();
    ok((await page.locator('.rm-box').count()) === 1, 'ONE MODULE (TASKS): the task form has the reminder section');
    await page.keyboard.press('Escape');
    await page.goto(ORIGIN + '/habits'); await page.waitForTimeout(2500);
    ok(/Привычки — модуль недоступен/.test(await page.locator('main').innerText()), 'ONE MODULE: habits stay locked (reminders for it never exist)');
  }
}
await browser.close().catch(() => {}); chrome.kill();
console.log(`ROLES: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
