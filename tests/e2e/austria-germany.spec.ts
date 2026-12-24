import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const score = (page: Page) => page.locator('[data-score="points"]')
const outcome = (page: Page) => page.locator('[data-outcome]')
const choose = (page: Page, group: string, option: string) =>
  page.getByRole('group', { name: group, exact: true }).getByText(option, { exact: true }).click()

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: '2026-12-23T12:00:00Z' })
})

test('Austria: answers change the score, survive a reload and can be deleted', async ({ page }) => {
  await page.goto('/austria')
  // 20 degree, 10 work, 10 language, 20 age
  await expect(score(page)).toHaveText('60')
  await expect(page.getByText('10 below the pass mark, 70')).toBeVisible()
  await choose(page, 'Your highest qualification', 'Degree in mathematics, informatics, natural sciences or technology')
  await expect(score(page)).toHaveText('70')
  await page.reload()
  await expect(score(page)).toHaveText('70')
  await page.getByRole('button', { name: 'Delete my answers' }).click()
  await expect(score(page)).toHaveText('60')
})

test('Austria: the visa and the card ask for different things', async ({ page }) => {
  await page.goto('/austria')
  await expect(page.getByRole('group', { name: 'Is the pay adequate for that job?' })).toBeVisible()
  await choose(page, 'What are you applying for?', 'Job-seeker visa')
  await expect(page.getByRole('group', { name: 'Is the pay adequate for that job?' })).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Can you show accommodation in Austria?' })).toBeVisible()
})

test('Germany: a recognised qualification needs no points', async ({ page }) => {
  await page.goto('/germany')
  await expect(score(page)).toHaveText('4')
  await expect(page.getByText('Up to 5 once your open answers are known')).toBeVisible()
  await choose(page, 'Your qualification', 'German, or fully recognised in Germany')
  await expect(score(page)).toHaveText('No points needed')
  await expect(outcome(page)).toHaveText('Some still open')
  await choose(page, 'Can you cover your living costs in Germany?', 'Yes')
  await expect(outcome(page)).toHaveText('All met')
})

test('Germany: a suggestion can be tried and undone', async ({ page }) => {
  await page.goto('/germany')
  await page.getByRole('button', { name: 'Reach B2 in German' }).click()
  await expect(score(page)).toHaveText('7')
  await page.getByRole('button', { name: 'Undo the last change' }).click()
  await expect(score(page)).toHaveText('4')
})

test('Germany: the 2026 living costs are not reused in 2027', async ({ page }) => {
  await page.goto('/germany')
  await expect(page.getByText('€1,091 a month')).toBeVisible()
  await page.clock.setSystemTime('2027-01-02T12:00:00Z')
  await page.reload()
  await expect(page.getByText('The amount for 2027 is not confirmed.')).toBeVisible()
  await expect(page.getByText('€1,091')).toHaveCount(0)
})

for (const [path, opened] of [['/ar/austria', 'تأشيرة البحث عن عمل'], ['/ar/germany', 'ألماني، أو معترف به بالكامل في ألمانيا']] as const) {
  test(`${path} is accessible in its other state`, async ({ page }) => {
    await page.goto(path)
    await page.getByText('استخدم تاريخ ميلادي').click()
    await page.getByText(opened, { exact: true }).click()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
}
