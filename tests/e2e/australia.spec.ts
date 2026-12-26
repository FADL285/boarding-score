import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

const score = (page: Page, version: string) => page.locator(`[data-score="${version}"]`)
const choose = (page: Page, group: string, option: string) =>
  page.getByRole('group', { name: group, exact: true }).getByText(option, { exact: true }).click()

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: '2026-12-23T12:00:00Z' })
})

test('answers change both scores, survive a reload and can be deleted', async ({ page }) => {
  await page.goto('/australia')
  await expect(score(page, 'au-current')).toHaveText('70')
  await expect(score(page, 'au-2027-07')).toHaveText('112')
  await expect(page.getByText('Pass mark not confirmed')).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('boarding-score:australia'))).toBeNull()

  await choose(page, 'Your English', 'Superior')
  await page.getByRole('slider', { name: 'Your age when you are invited' }).fill('33')
  await expect(score(page, 'au-current')).toHaveText('75')
  await expect(score(page, 'au-2027-07')).toHaveText('132')

  await page.reload()
  await expect(score(page, 'au-current')).toHaveText('75')
  await page.getByRole('button', { name: 'Delete my answers' }).click()
  await expect(score(page, 'au-current')).toHaveText('70')
  expect(await page.evaluate(() => localStorage.getItem('boarding-score:australia'))).toBeNull()
})

test('a suggestion can be tried and undone', async ({ page }) => {
  await page.goto('/australia')
  await page.getByRole('button', { name: 'Reach Superior English' }).click()
  await expect(score(page, 'au-current')).toHaveText('80')
  await page.getByRole('button', { name: 'Undo the last change' }).click()
  await expect(score(page, 'au-current')).toHaveText('70')
})

test('an unpublished rule stays out of the score', async ({ page }) => {
  await page.goto('/australia')
  await choose(page, 'Which visa?', '190, nominated by a state')
  await page.getByLabel('If your state were in group').selectOption('Group 3')
  await expect(page.getByText('Hypothetical score: 127')).toBeVisible()
  await expect(score(page, 'au-2027-07')).toHaveText('112')
})

test('an invitation is checked against its deadline', async ({ page }) => {
  await page.goto('/australia')
  await page.getByText('I already have an invitation').click()
  await page.getByLabel('Invitation date').fill('2027-01-10')
  await page.getByLabel('Invitation date').blur()
  await page.getByLabel('Date you plan to apply').fill('2027-01-09')
  await page.getByLabel('Date you plan to apply').blur()
  await page.getByLabel('Points stated in the invitation').fill('70')
  await page.getByLabel('Points stated in the invitation').blur()
  await expect(page.getByRole('alert').getByText('must be on or after')).toBeVisible()
  await page.getByLabel('Date you plan to apply').fill('2027-03-12')
  await page.getByLabel('Date you plan to apply').blur()
  await expect(page.getByText('You must apply within 60 days of the invitation, by 11 March 2027.')).toBeVisible()
})

test('only the new test is left after 30 June 2027', async ({ page }) => {
  await page.clock.setSystemTime('2027-07-02T12:00:00Z')
  await page.goto('/australia')
  await expect(score(page, 'au-current')).toHaveCount(0)
  await expect(score(page, 'au-2027-07')).toHaveText('112')
})

test('an unpublished rule is tried on the dates of the saved invitation', async ({ page }) => {
  await page.clock.setSystemTime('2027-07-02T12:00:00Z')
  await page.goto('/australia')
  await page.evaluate(() => localStorage.setItem('boarding-score:australia', JSON.stringify({
    answers: { visa: '190', birthDate: '1997-06-25' },
    invite: { date: '2027-06-20', application: '2027-07-02', score: 70, relationshipChanged: false }
  })))
  await page.reload()
  await expect(score(page, 'au-2027-07')).toHaveText('120')
  await page.getByLabel('If your state were in group').selectOption('Group 5')
  await expect(page.getByText('Hypothetical score: 145')).toBeVisible()
})

test('damaged stored answers fall back to the sample', async ({ page }) => {
  await page.goto('/australia')
  await page.evaluate(() => localStorage.setItem('boarding-score:australia', '{broken'))
  await page.reload()
  await expect(score(page, 'au-current')).toHaveText('70')
})

test('every optional part is accessible when open', async ({ page }) => {
  await page.goto('/ar/australia')
  await choose(page, 'أي تأشيرة؟', '491 الإقليمية')
  await choose(page, 'شريك حياتك', 'شريكي يتقدم معي')
  await choose(page, 'مستوى المهارة في هذا العمل', 'المستويان 1 و2')
  await page.getByText('وصلتني دعوة بالفعل').click()
  await page.getByText('استخدم تاريخ ميلادي').click()
  await page.getByLabel('تاريخ الميلاد').fill('1996-05-01')
  await page.getByLabel('تاريخ الميلاد').blur()
  await expect(page.getByText('في 1 مايو 2030 تبلغ 34')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a suggestion shows what it adds under each test', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('boarding-score:australia', JSON.stringify({ answers: { overseasMonths: 0, australianMonths: 0 } })))
  await page.goto('/australia')
  // Three years outside Australia: 5 points today, and 20 from July 2027.
  const row = page.getByRole('button', { name: 'Have 3 years of skilled work outside Australia' })
  await expect(row).toContainText('+5')
  await expect(row).toContainText('+20')
})
