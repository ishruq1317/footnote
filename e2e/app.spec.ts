// The signed-in journey against a real backend (local Supabase in CI).
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import factorRows from '../data/factors.json' with { type: 'json' }
import { calculate, type Factor } from '../src/engine'
import { fmtTonnes } from '../src/lib/format'

test.skip(!process.env.VITE_SUPABASE_URL, 'needs a backend: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY at build time')
test.describe.configure({ mode: 'serial' })

// The same library the database was seeded from (supabase/migrations/*_import_factors.sql).
const factors: Factor[] = (factorRows as Omit<Factor, 'id' | 'version' | 'organisation_id'>[]).map((f) => ({ ...f, id: `${f.factor_key}@1`, version: 1, organisation_id: null }))

const email = `e2e-${Date.now()}@example.com`
const password = 'correct horse battery staple'

async function rejectConsent(page: Page) {
  // The banner loads lazily: wait for it, but a context that already chose sees none.
  const reject = page.getByRole('button', { name: 'Reject all' })
  if (await reject.waitFor({ timeout: 5_000 }).then(() => true, () => false)) await reject.click()
}

async function signIn(page: Page) {
  await page.goto('/en/login')
  await rejectConsent(page)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/en\/app/)
}

test('sign up, set up a company and see the empty dashboard', async ({ page }) => {
  await page.goto('/en/signup')
  await rejectConsent(page)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.locator('#terms').click()
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/en\/app\/onboarding/)

  await page.locator('#name').fill('E2E Test GmbH')
  await page.locator('#country').selectOption('DE')
  await page.locator('#employees').fill('12')
  await page.getByLabel('Site 1 name').fill('Berlin office')
  await page.getByRole('button', { name: 'Create company' }).click()
  await expect(page).toHaveURL(/\/en\/app$/)
  await expect(page.getByText('No data yet')).toBeVisible()
})

test('add a bill; the dashboard total equals the engine', async ({ page }) => {
  await signIn(page)
  await page.goto('/en/app/data/new?category=electricity')
  await page.locator('#quantity').fill('1000')
  await page.locator('#unit').selectOption('kWh')
  await page.locator('#period_start').fill('2026-01-01')
  await page.locator('#period_end').fill('2026-01-31')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page).toHaveURL(/\/en\/app\/data$/)
  await expect(page.getByText('1 record')).toBeVisible()

  const expected = calculate({ category: 'electricity', quantity: 1000, unit: 'kWh', period_start: '2026-01-01', region: 'DE' }, factors, [])
    .filter((r) => r.method !== 'market')
    .reduce((s, r) => s + r.kg_co2e, 0)
  await page.goto('/en/app')
  const total = page.getByRole('button', { name: /^Total footprint 2026:/ })
  await expect(total).toContainText(fmtTonnes(expected, 'en'))

  // The working opens on focus and names the source.
  await total.focus()
  await expect(page.getByText('Working')).toBeVisible()
  await expect(page.getByText(/Ember/).first()).toBeVisible()

  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)).toEqual([])
})

test('import a CSV: errors by line, duplicates skipped', async ({ page }) => {
  await signIn(page)
  await page.goto('/en/app/import')
  const csv = [
    'site,category,quantity,unit,period_start,period_end,quality',
    'Berlin office,natural_gas,5000,kWh,2026-02-01,2026-02-28,measured',
    'Berlin office,natural_gas,not-a-number,kWh,2026-03-01,2026-03-31,measured',
    'Berlin office,electricity,1000,kWh,2026-01-01,2026-01-31,measured',
  ].join('\n')
  await page.locator('#csv').setInputFiles({ name: 'bills.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
  await expect(page.getByText('1 row ready to import')).toBeVisible()
  await expect(page.getByText('1 row has problems')).toBeVisible()
  await expect(page.getByRole('cell', { name: '3', exact: true })).toBeVisible() // the bad row's line number
  await page.getByRole('button', { name: 'Import 1 row' }).click()
  await expect(page.getByText('1 record imported')).toBeVisible()
})

test('a shared report is frozen, readable without an account, and can be revoked', async ({ page, browser, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await signIn(page)
  await page.goto('/en/app/reports')
  await page.locator('#r-lang').selectOption('de')
  await expect(page.getByRole('heading', { name: 'CO₂-Fußabdruck 2026' }).or(page.locator('article.report h1'))).toBeVisible()
  await page.getByRole('button', { name: 'Create share link' }).click()
  await expect(page.getByText('Link copied')).toBeVisible()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  expect(url).toMatch(/\/de\/r\/[0-9a-f]{64}$/)

  const outsider = await browser.newContext()
  const reader = await outsider.newPage()
  await reader.goto(url)
  await expect(reader.locator('article.report')).toBeVisible()
  await expect(reader.locator('#footnotes li').first()).toBeVisible()

  await page.getByRole('button', { name: 'Revoke' }).first().click()
  await expect(page.getByText('Link revoked')).toBeVisible()
  await reader.reload()
  await expect(reader.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(reader.locator('article.report')).toHaveCount(0)
  await outsider.close()
})

test('sign out and back in', async ({ page }) => {
  await signIn(page)
  await page.getByRole('button', { name: 'Sign out' }).first().click()
  await expect(page).toHaveURL(/\/en(\/login)?$/)
  await signIn(page)
})

test('the demo opens a labelled sandbox without an account', async ({ browser }) => {
  const visitor = await browser.newContext()
  const page = await visitor.newPage()
  await page.goto('/en/login?demo=1')
  await expect(page).toHaveURL(/\/en\/app/, { timeout: 20_000 })
  await expect(page.getByText('Demo company with generated data').first()).toBeVisible()
  await visitor.close()
})
