// Screenshots for the landing page and the README, taken from the real app with the demo company.
// Needs a running build with a backend:  npm run build && npm run preview -- --port 4317
// Then:  npm run screenshots            (BASE_URL=https://… to shoot another deployment)
// Writes public/screenshots/ (served by the landing page) and docs/screenshots/ (README).
import { mkdirSync, rmSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { chromium } from '@playwright/test'

const BASE = process.env.BASE_URL ?? 'http://localhost:4317'
const PUB = 'public/screenshots'
const DOCS = 'docs/screenshots'
mkdirSync(PUB, { recursive: true })
mkdirSync(DOCS, { recursive: true })

const browser = await chromium.launch()

async function demoPage(colorScheme = 'light', width = 1280, height = 800) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, locale: 'en-GB', reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(`${BASE}/en/login?demo=1`)
  await page.getByRole('button', { name: 'Reject all' }).click()
  await page.waitForURL(/\/en\/app/, { timeout: 30_000 })
  await page.getByText('Demo company with generated data').first().waitFor()
  return page
}

const settle = (page) => page.waitForLoadState('networkidle').then(() => page.waitForTimeout(400))
const total = (page) => page.getByRole('button', { name: /^Total footprint \d{4}:/ })

const page = await demoPage()

// Dashboard, then the same figure with its working open.
await total(page).waitFor()
await settle(page)
await page.screenshot({ path: `${PUB}/feature-dashboard.png` })
await page.screenshot({ path: `${DOCS}/dashboard-light.png` })
// Total near the top, so the working opens downwards in full.
const nearTop = (p) => total(p).evaluate((el) => { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90) })
await nearTop(page)
await total(page).focus()
await page.getByText('Working').waitFor()
await page.waitForTimeout(300)
await page.screenshot({ path: `${PUB}/feature-cited.png` })
await page.screenshot({ path: `${DOCS}/cited.png` })

// Activity entry.
await page.goto(`${BASE}/en/app/data/new`)
await settle(page)
await page.screenshot({ path: `${PUB}/feature-entry.png` })

// CSV import with one bad row, so the line-numbered error shows.
await page.goto(`${BASE}/en/app/import`)
const csv = [
  'site,category,quantity,unit,period_start,period_end,quality',
  'Leipzig print works,natural_gas,18400,kWh,2026-10-01,2026-10-31,measured',
  'Leipzig print works,electricity,21950,kWh,2026-10-01,2026-10-31,measured',
  'Rotterdam sales office,electricity,abc,kWh,2026-10-01,2026-10-31,measured',
].join('\n')
await page.locator('#csv').setInputFiles({ name: 'october.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
await page.getByText(/ready to import/).waitFor()
await page.getByRole('heading', { name: '3. Check and import' }).evaluate((el) => { el.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90) })
await settle(page)
await page.screenshot({ path: `${PUB}/feature-import.png` })

await page.goto(`${BASE}/en/app/targets`)
await settle(page)
await page.screenshot({ path: `${PUB}/feature-targets.png` })

await page.goto(`${BASE}/en/app/reports`)
await page.locator('article.report').waitFor()
await settle(page)
await page.screenshot({ path: `${PUB}/feature-report.png` })

// Sample report pages: the report at A4 width (794 px at 96 dpi), cut into four page-sized images.
await page.setViewportSize({ width: 794, height: 1123 })
await page.emulateMedia({ media: 'print' })
await settle(page)
const box = await page.locator('article.report').boundingBox()
for (let i = 0; i < 4; i++) {
  const y = box.y + i * 1123
  if (y >= box.y + box.height) throw new Error(`The sample report has only ${i} pages; the landing page shows 4.`)
  await page.screenshot({ path: `${PUB}/report-${i + 1}.png`, fullPage: true, clip: { x: box.x, y, width: 794, height: Math.min(1123, box.y + box.height - y) } })
}
await page.context().close()

// Dark dashboard for the README's <picture>.
const dark = await demoPage('dark')
await total(dark).waitFor()
await settle(dark)
await dark.screenshot({ path: `${DOCS}/dashboard-dark.png` })

// GIF frames: a figure opening its footnote (assembled with Pillow if Python has it).
const frames = '.cache/gif'
rmSync(frames, { recursive: true, force: true })
mkdirSync(frames, { recursive: true })
await dark.context().close()
const g = await demoPage('light', 960, 600)
await total(g).waitFor()
await settle(g)
await nearTop(g)
const tb = await total(g).boundingBox()
const shot = (n) => g.screenshot({ path: `${frames}/${String(n).padStart(3, '0')}.png` })
let n = 0
for (let i = 0; i < 6; i++) await shot(n++)
await g.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 8 })
await g.getByText('Working').waitFor()
for (let i = 0; i < 14; i++) await shot(n++)
await g.context().close()
await browser.close()

try {
  execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-I', '-c', `
import sys, glob
from PIL import Image
files = sorted(glob.glob(sys.argv[1] + '/*.png'))
imgs = [Image.open(f).convert('P', palette=Image.ADAPTIVE, colors=128) for f in files]
imgs[0].save(sys.argv[2], save_all=True, append_images=imgs[1:], duration=120, loop=0, optimize=True)
`, frames, `${DOCS}/cited.gif`], { stdio: 'inherit' })
} catch {
  console.warn('No Python with Pillow: skipped docs/screenshots/cited.gif')
}
console.log('Wrote', readdirSync(PUB).length, 'files to', PUB, 'and', readdirSync(DOCS).length, 'to', DOCS)
