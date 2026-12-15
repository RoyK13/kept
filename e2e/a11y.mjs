// Runs axe-core on each page in both themes. Needs the dev server: node e2e/a11y.mjs
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const axeSrc = require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')
const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:5173'
const b = await chromium.launch()
let total = 0
for (const theme of ['light', 'dark']) for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const ctx = await b.newContext({ viewport: vp }); const p = await ctx.newPage()
  await p.addInitScript((t) => localStorage.setItem('kept-theme', t), theme)
  await p.goto(BASE); await p.evaluate(() => sessionStorage.setItem('kept-demo', '1')); await p.reload()
  await p.waitForSelector('[data-testid="safe-per-day"]')
  for (const name of ['Overview', 'Transactions', 'Budgets', 'Settings']) {
    const label = vp.width < 700 && name === 'Transactions' ? 'Activity' : name
    await p.getByRole('link', { name: label }).first().click(); await p.waitForTimeout(600)
    await p.evaluate(axeSrc)
    const r = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }))
    for (const v of r.violations) { total++; console.log(`${theme} ${vp.width} ${name}: ${v.id} (${v.impact}) ${v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(' ; ')}`) }
  }
  await ctx.close()
}
await b.close(); console.log(total ? `${total} violations` : 'NO AXE VIOLATIONS'); process.exit(total ? 1 : 0)
