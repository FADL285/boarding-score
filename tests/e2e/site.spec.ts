import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const pages = ['/', '/australia', '/ar/australia', '/canada', '/ar/canada', '/austria', '/ar/austria', '/germany', '/ar/germany', '/compare', '/ar/compare', '/dates', '/ar/dates', '/fees', '/ar/fees', '/dv', '/ar/dv', '/connect', '/ar/connect', '/guides', '/ar/guides', '/guides/australia', '/ar/guides/australia', '/guides/canada', '/ar/guides/canada', '/guides/austria', '/ar/guides/austria', '/guides/germany', '/ar/guides/germany', '/guides/sources-and-scams', '/ar/guides/sources-and-scams', '/sources', '/ar/sources', '/terms', '/privacy', '/ar', '/ar/terms', '/ar/privacy', '/nothing-here', '/ar/nothing-here']

for (const path of pages) {
  test(`${path} works in both themes, loads nothing from outside and has no blocked script`, async ({ page }) => {
    const problems: string[] = []
    page.on('console', (message) => {
      const expected404 = path.includes('nothing') && message.text().includes('404')
      if (['error', 'warning'].includes(message.type()) && !expected404) problems.push(message.text())
    })
    page.on('pageerror', error => problems.push(error.message))
    page.on('request', (request) => {
      if (!request.url().startsWith('http://localhost:8787') && !request.url().startsWith('data:')) problems.push(request.url())
    })

    const response = await page.goto(path)
    expect(response?.status()).toBe(path.includes('nothing') ? 404 : 200)
    const arabic = path.startsWith('/ar')
    await expect(page.locator('html')).toHaveAttribute('lang', arabic ? 'ar' : 'en')
    await expect(page.locator('html')).toHaveAttribute('dir', arabic ? 'rtl' : 'ltr')

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(problems).toEqual([])
  })
}

test('theme choice survives a reload, and undoing it follows the system again', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await expect(page.locator('html')).toHaveClass(/light/)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('addresses have no trailing slash', async ({ page }) => {
  await page.goto('/privacy/')
  await expect(page).toHaveURL(/\/privacy$/)
})

test('language link opens the same page in the other language', async ({ page }) => {
  await page.goto('/privacy')
  await page.getByRole('link', { name: 'العربية' }).click()
  await expect(page).toHaveURL(/\/ar\/privacy$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الخصوصية')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
})

test('an injected inline script is blocked', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const script = document.createElement('script')
    script.textContent = 'window.injected = true'
    document.head.append(script)
  })
  expect(await page.evaluate(() => 'injected' in window)).toBe(false)
})

test('guides open from the home page, show the rule values and lead to the calculator', async ({ page }) => {
  await page.goto('/ar')
  await page.getByRole('link', { name: 'الأدلة' }).first().click()
  await page.getByRole('link', { name: 'كيف يعمل نظام النقاط في أستراليا' }).click()
  await expect(page.getByText('حد النجاح هو 65')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'حد النجاح: غير مؤكد' })).toBeVisible()
  await page.getByRole('link', { name: 'افتح الحاسبة' }).click()
  await expect(page).toHaveURL(/\/ar\/australia$/)
})

test('an unknown guide is a missing page', async ({ page }) => {
  expect((await page.goto('/guides/nothing-here'))?.status()).toBe(404)
})
