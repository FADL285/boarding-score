import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const score = (page: Page) => page.locator('[data-score="crs"]')
const program = (page: Page, id: string) => page.locator(`[data-program="${id}"]`)
const choose = (page: Page, group: string, option: string) =>
  page.getByRole('group', { name: group, exact: true }).getByText(option, { exact: true }).click()

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: '2026-12-23T12:00:00Z' })
})

test('answers change the score, survive a reload and can be deleted', async ({ page }) => {
  await page.goto('/canada')
  // 105 age, 120 education, 92 language, 38 combinations
  await expect(score(page)).toHaveText('355')
  await choose(page, 'Do you have a valid Canadian job offer?', 'Yes, 1.5 times')
  await expect(score(page)).toHaveText('425')
  await page.reload()
  await expect(score(page)).toHaveText('425')
  await page.getByRole('button', { name: 'Delete my answers' }).click()
  await expect(score(page)).toHaveText('355')
  expect(await page.evaluate(() => localStorage.getItem('boarding-score:canada'))).toBeNull()
})

test('one program is enough', async ({ page }) => {
  await page.goto('/canada')
  await expect(program(page, 'worker')).toContainText('Not met')
  for (const ability of ['Speaking', 'Listening', 'Reading', 'Writing']) await page.getByLabel(ability).selectOption({ value: '9' })
  await choose(page, 'Is that qualification Canadian, or assessed for immigration to Canada?', 'Foreign, assessed')
  await choose(page, 'Is one of those years continuous, in the occupation you will apply with?', 'Yes')
  await expect(program(page, 'worker')).toContainText('Not known yet')
  await expect(page.getByText('You must show 15,263 Canadian dollars for a family of 1.').first()).toBeVisible()
  await page.getByLabel('Savings you can show').fill('16000')
  await page.getByLabel('Savings you can show').blur()
  for (const question of ['Do you plan to live outside Quebec?', 'Are your test results still valid?', 'Are you admissible to Canada?']) await choose(page, question, 'Yes')
  await expect(program(page, 'worker')).toContainText('Met')
  await expect(page.getByText('You meet the conditions we check for at least one program')).toBeVisible()
})

test('a suggestion can be tried and undone', async ({ page }) => {
  await page.goto('/canada')
  await page.getByRole('button', { name: 'Get a provincial nomination' }).click()
  await expect(score(page)).toHaveText('955')
  await page.getByRole('button', { name: 'Undo the last change' }).click()
  await expect(score(page)).toHaveText('355')
  expect(await page.evaluate(() => localStorage.getItem('boarding-score:canada'))).toBeNull()
})

test('a trial cannot be undone after a later change', async ({ page }) => {
  await page.goto('/canada')
  await page.getByRole('button', { name: 'Get a provincial nomination' }).click()
  await choose(page, 'Do you have a valid Canadian job offer?', 'Yes, 1.5 times')
  await expect(page.getByRole('button', { name: 'Undo the last change' })).toHaveCount(0)
})

test('a refused birth date stays visible with its error', async ({ page }) => {
  await page.goto('/canada')
  await page.getByText('Use my birth date instead').click()
  const birth = page.getByLabel('Birth date', { exact: true })
  await birth.fill('1990-05-10')
  await birth.blur()
  await expect(page.getByRole('slider', { name: 'Your age' })).toHaveCount(0)
  await birth.fill('2030-01-01')
  await birth.blur()
  await expect(page.getByText('Enter a birth date in the past.')).toBeVisible()
  await expect(birth).toHaveValue('2030-01-01')
  await birth.fill('0199-01-01')
  await expect(birth).toBeVisible()
})

test('deleting the answers clears a refused birth date', async ({ page }) => {
  await page.goto('/canada')
  await page.getByText('Use my birth date instead').click()
  const birth = page.getByLabel('Birth date', { exact: true })
  await birth.fill('1990-05-10')
  await birth.blur()
  await birth.fill('2030-01-01')
  await birth.blur()
  await expect(page.getByText('Enter a birth date in the past.')).toBeVisible()
  await page.getByRole('button', { name: 'Delete my answers' }).click()
  await expect(page.getByText('Enter a birth date in the past.')).toHaveCount(0)
  await expect(birth).toHaveValue('')
})

test('a change in another tab ends the undo, even when it is changed back', async ({ page, context }) => {
  await page.goto('/canada')
  await page.getByRole('button', { name: 'Get a provincial nomination' }).click()
  const undo = page.getByRole('button', { name: 'Undo the last change' })
  await expect(undo).toBeVisible()
  const other = await context.newPage()
  await other.goto('/canada')
  await other.evaluate(() => {
    const key = 'boarding-score:canada'
    const tried = localStorage.getItem(key)!
    localStorage.setItem(key, JSON.stringify({ ...JSON.parse(tried), age: 41 }))
    localStorage.setItem(key, tried)
  })
  await expect(undo).toHaveCount(0)
})

test('rounds under earlier rules are not compared', async ({ page }) => {
  await page.goto('/canada')
  await expect(page.getByRole('row').filter({ hasText: 'Round 461' })).toContainText('-163')
  await expect(page.getByRole('row').filter({ hasText: 'Round 453' })).toContainText('Earlier rules')
})

test('a device clock before the rules does not stop the page', async ({ page }) => {
  await page.clock.setSystemTime('2026-01-01T12:00:00Z')
  await page.goto('/canada')
  await expect(score(page)).toHaveText('355')
})

test('every optional part is accessible when open', async ({ page }) => {
  await page.goto('/ar/canada')
  await choose(page, 'الزوج أو الشريك', 'سيأتي معي')
  await page.getByText('لدي أيضًا نتيجة اختبار فرنسية').click()
  await page.getByRole('slider', { name: 'خبرة العمل داخل كندا' }).fill('1')
  await choose(page, 'هل لديك خبرة سنتين في حرفة واحدة مؤهلة خلال آخر 5 سنوات؟', 'نعم')
  await choose(page, 'هل لديك عرض عمل كندي صالح؟', 'نعم، ضعفان')
  await page.getByText('استخدم تاريخ ميلادي').click()
  await page.getByText('جدول الاختيار:').click()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
