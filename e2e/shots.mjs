// Takes reference screenshots of every page in the demo at 1440 and 390, light and dark.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { startServer } from './server.mjs';

const { url: base, close } = await startServer();
const out = process.argv[2] ?? 'docs/design';
mkdirSync(out, { recursive: true });
const pages = [
  ['overview', '/'],
  ['transactions', '/transactions'],
  ['budgets', '/budgets'],
  ['settings', '/settings'],
  ['add', '/add'],
];
const browser = await chromium.launch();
for (const [w, h] of [
  [1440, 900],
  [390, 844],
]) {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({
      viewport: { width: w, height: h },
      colorScheme: scheme,
    });
    const page = await ctx.newPage();
    await page.goto(base);
    await page.getByRole('button', { name: 'Create account' }).first().waitFor();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${out}/welcome-${w}-${scheme}.png`, fullPage: true });
    await page.evaluate(() => sessionStorage.setItem('kept-demo', '1'));
    await page.reload();
    for (const [name, path] of pages) {
      if (w >= 768 && name === 'add') continue;
      await page.evaluate((p) => {
        window.history.pushState({}, '', p);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, path);
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${out}/${name}-${w}-${scheme}.png`, fullPage: true });
    }
    await page.evaluate(() => {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await page.getByRole('button', { name: "Edit this month's money" }).click();
    await page.getByRole('dialog').waitFor();
    await page.screenshot({ path: `${out}/money-dialog-${w}-${scheme}.png` });
    await page.keyboard.press('Escape');
    await ctx.close();
  }
}
await browser.close();
await close();
console.log('done');
