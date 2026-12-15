// End-to-end check of the demo-mode app. Run with the dev server up:
//   npm run dev -- --port 5173 --host 127.0.0.1   then   node e2e/demo.mjs
import { createRequire } from 'node:module'
import fs from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
let failed = 0
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${extra}`); if (!ok) failed++ }

const browser = await chromium.launch()
for (const [label, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  for (const theme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport, acceptDownloads: true })
    const page = await ctx.newPage()
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errs.push(m.text()))
    await page.addInitScript((t) => localStorage.setItem('kept-theme', t), theme)
    const tag = `[${label}/${theme}]`
    await page.goto(BASE)
    await page.evaluate(() => sessionStorage.setItem('kept-demo', '1')); await page.reload()
    await page.waitForSelector('[data-testid="safe-per-day"]')
    check(`${tag} theme applied`, (await page.evaluate(() => document.documentElement.dataset.theme)) === theme)

    // quick add changes the safe-to-spend number
    const before = await page.getByTestId('safe-per-day').innerText()
    if (label === 'desktop') {
      await page.getByLabel(/Add an expense or income/).fill('lunch 2000 today')
      await page.getByLabel(/Add an expense or income/).press('Enter')
    } else {
      await page.getByRole('link', { name: 'Add' }).click()
      for (const k of ['2', '0', '0', '0']) await page.getByRole('button', { name: k, exact: true }).click()
      await page.getByRole('button', { name: /^Save/ }).click()
      await page.waitForSelector('[data-testid="safe-per-day"]')
    }
    await page.waitForFunction((b) => document.querySelector('[data-testid="safe-per-day"]')?.textContent !== b, before, { timeout: 5000 }).catch(() => {})
    const after = await page.getByTestId('safe-per-day').innerText()
    check(`${tag} quick add updates safe per day`, before !== after, `(${before} -> ${after})`)

    // budgets edit persists
    await page.getByRole('link', { name: 'Budgets' }).first().click()
    const health = page.getByLabel('Health budget in rupees')
    await health.fill('1500')
    await health.blur()
    await page.waitForTimeout(300)
    check(`${tag} budget saved`, (await page.locator('main').innerText()).includes('34,500'))

    // export
    await page.getByRole('link', { name: 'Settings' }).first().click()
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export transactions/ }).click()])
    const csv = fs.readFileSync(await dl.path(), 'utf8')
    check(`${tag} csv export`, csv.startsWith('date,type,amount_rupees') && /,expense,2000\.00,/.test(csv))

    // theme switch from settings
    const other = theme === 'light' ? 'Dark' : 'Light'
    await page.getByRole('main').getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: other }).click()
    check(`${tag} theme switch`, (await page.evaluate(() => document.documentElement.dataset.theme)) === other.toLowerCase())

    // clear demo data returns to welcome
    await page.getByRole('button', { name: 'Clear demo data' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Clear', exact: true }).click()
    await page.getByRole('button', { name: 'Create account' }).first().waitFor({ timeout: 5000 }).then(
      () => check(`${tag} clear demo returns to welcome`, true),
      () => check(`${tag} clear demo returns to welcome`, false),
    )
    check(`${tag} no console errors`, errs.length === 0, errs.join(' | '))
    await ctx.close()
  }
}
await browser.close()
console.log(failed ? `\n${failed} FAILED` : '\nALL E2E PASSED')
process.exit(failed ? 1 : 0)
