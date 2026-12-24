import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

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
    await section.getByRole('button').click()
    await expect(section.getByRole('button')).toHaveText(/Copied|تم النسخ/)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text)
    // The site's own files may still be loading ahead of a visit.
    const { origin } = new URL(page.url())
    expect(requests.filter(url => !url.startsWith(`${origin}/_nuxt/`))).toEqual([])
    for (const link of await section.getByRole('link').all()) expect(new URL((await link.getAttribute('href'))!)).toMatchObject({ pathname: '/', search: '', hash: '' })
    expect((await new AxeBuilder({ page }).include('[data-explain]').analyze()).violations).toEqual([])
  })
}
