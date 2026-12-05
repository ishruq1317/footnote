import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const sameOrigin = (url: string) => url.startsWith('http://localhost:4173') || url.startsWith('data:') || url.startsWith('blob:')
const supabase = process.env.VITE_SUPABASE_URL ?? ''

/** Every request the page makes, to prove nothing optional or third-party loads before consent. */
function recordRequests(page: Page) {
  const urls: string[] = []
  page.on('request', (r) => urls.push(r.url()))
  return urls
}

test.describe('cookie consent', () => {
  test('stores nothing optional and calls no third party before a choice', async ({ page, context }) => {
    const urls = recordRequests(page)
    await page.goto('/en')
    await expect(page.getByRole('region', { name: 'Your privacy choices' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Accept all' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Reject all' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Customise' })).toBeVisible()

    expect((await context.cookies()).map((c) => c.name)).toEqual([])
    const keys = await page.evaluate(() => Object.keys(localStorage))
    expect(keys.filter((k) => k !== 'footnote-lang' && !k.startsWith('sb-'))).toEqual([])
    expect(urls.filter((u) => !sameOrigin(u) && !(supabase && u.startsWith(supabase)))).toEqual([])
    expect(urls.some((u) => /fonts\.(googleapis|gstatic)\.com/.test(u))).toBe(false)
  })

  test('accept, reject and customise have the same weight', async ({ page }) => {
    await page.goto('/en')
    const style = (name: string) =>
      page.getByRole('button', { name }).evaluate((el) => {
        const s = getComputedStyle(el)
        return [s.backgroundColor, s.color, s.fontSize, s.fontWeight, s.borderColor].join('|')
      })
    const accept = await style('Accept all')
    expect(await style('Reject all')).toBe(accept)
    expect(await style('Customise')).toBe(accept)
  })

  test('reject all records only the necessary category', async ({ page, context }) => {
    await page.goto('/en')
    await page.getByRole('button', { name: 'Reject all' }).click()
    await expect(page.getByRole('region', { name: 'Your privacy choices' })).toBeHidden()
    const cookie = (await context.cookies()).find((c) => c.name === 'fn_consent')
    expect(cookie).toBeDefined()
    const value = JSON.parse(decodeURIComponent(cookie!.value)) as { categories: string[] }
    expect(value.categories).toEqual(['necessary'])
    // about six months
    const days = (cookie!.expires * 1000 - Date.now()) / 86_400_000
    expect(days).toBeGreaterThan(170)
    expect(days).toBeLessThan(190)
  })

  test('the banner has a language menu and the footer reopens the settings', async ({ page }) => {
    await page.goto('/en')
    await page.locator('#cc-lang').selectOption('de')
    await expect(page).toHaveURL(/\/de$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'de')
    await expect(page.getByRole('button', { name: 'Alle ablehnen' })).toBeVisible()
    await page.getByRole('button', { name: 'Alle ablehnen' }).click()
    await page.getByRole('button', { name: 'Cookie-Einstellungen' }).click()
    await expect(page.locator('#cc-main .pm')).toBeVisible()
  })
})

test.describe('languages', () => {
  for (const [lng, heading] of [['en', 'Questions and answers'], ['fr', /./], ['nl', /./]] as const) {
    test(`FAQ renders in ${lng} with the locale in the URL`, async ({ page }) => {
      await page.goto(`/${lng}/faq`)
      await expect(page.locator('html')).toHaveAttribute('lang', lng)
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading)
    })
  }

  test('the cookie policy is generated from the consent configuration', async ({ page }) => {
    await page.goto('/en/cookies')
    await expect(page.getByRole('cell', { name: 'fn_consent' })).toBeVisible()
    await expect(page.getByRole('cell', { name: 'footnote-lang' })).toBeVisible()
  })

  test('legal pages say they await legal review', async ({ page }) => {
    for (const doc of ['privacy', 'terms', 'imprint']) {
      await page.goto(`/en/${doc}`)
      await expect(page.getByText('Template awaiting legal review')).toBeVisible()
    }
  })
})

test('an unknown share link shows a plain "no longer valid" page', async ({ page }) => {
  await page.goto('/en/r/not-a-real-token')
  await expect(page.getByRole('heading', { name: 'This link is no longer valid' })).toBeVisible()
})

test.describe('accessibility (axe, WCAG 2.2 AA)', () => {
  for (const path of ['/en', '/en/pricing', '/en/faq', '/en/privacy', '/en/cookies', '/en/login', '/en/signup', '/de']) {
    test(path, async ({ page }) => {
      await page.goto(path)
      await expect(page.locator('#root')).not.toBeEmpty()
      await page.waitForLoadState('networkidle')
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
      const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([])
    })
  }
})
