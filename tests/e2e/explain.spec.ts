import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// Some browsers offer their own model, which has its own form and tests.
test.beforeEach(({ page }) => page.addInitScript(() => Reflect.deleteProperty(window, 'LanguageModel')))

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: '2026-12-24T12:00:00Z' })
})

test('the explanation follows the score', async ({ page }) => {
  await page.goto('/canada')
  const words = page.locator('[data-explain]')
  await expect(words).toContainText('You have 355 points out of 1,270.')
  await page.getByRole('button', { name: 'Get a provincial nomination' }).click()
  await expect(words).toContainText('You have 955 points out of 1,270.')
})

test('the explanation keeps points apart from the other conditions', async ({ page }) => {
  await page.goto('/austria')
  const words = page.locator('[data-explain]')
  await expect(words).toContainText('Some of the other conditions we check are still open.')
  for (const group of await page.getByRole('group').filter({ has: page.getByRole('radio', { name: 'Yes', exact: true }) }).all()) {
    await group.getByText('Yes', { exact: true }).click()
  }
  await expect(words).toContainText('short.')
  await expect(words).toContainText('All the conditions we check besides points are met.')
  await expect(words).not.toContainText('Conditions not met')
})

test('open points leave the pass mark unsettled', async ({ page }) => {
  await page.goto('/germany')
  const words = page.locator('[data-explain]')
  await page.getByRole('group', { name: 'Your German' }).getByText('A2', { exact: true }).click()
  await expect(words).toContainText('You have 5 points, and the pass mark is 6. Some points are still open')
})

for (const path of ['/australia', '/ar/canada', '/austria', '/ar/germany']) {
  test(`${path} shows the whole prompt, then copies exactly that`, async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const requests: string[] = []
    await page.goto(path)
    const section = page.locator('[data-explain]')
    await expect(section.locator('textarea')).toHaveCount(0)
    await section.locator('summary').click()
    const text = await section.locator('textarea').inputValue()
    expect(text).toContain('"age":')
    page.on('request', request => requests.push(request.url()))
    await section.getByRole('button', { name: /Copy|انسخ/ }).click()
    await expect(section.getByRole('button', { name: /Copied|تم النسخ/ })).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text)
    // The site's own files may still be loading ahead of a visit.
    const { origin } = new URL(page.url())
    expect(requests.filter(url => !url.startsWith(`${origin}/_nuxt/`) && !(url.startsWith(origin) && new URL(url).pathname.endsWith('/_payload.json')))).toEqual([])
    for (const link of await section.locator('a[href^="https:"]').all()) expect(new URL((await link.getAttribute('href'))!)).toMatchObject({ pathname: '/', search: '', hash: '' })
    expect((await new AxeBuilder({ page }).include('[data-explain]').analyze()).violations).toEqual([])
  })
}
