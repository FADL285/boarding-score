import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: '2026-12-24T12:00:00Z' })
})

test('comparison filters by job offer and shows the pay in force and the next one', async ({ page }) => {
  await page.goto('/compare')
  await expect(page.locator('[data-route]')).toHaveCount(15)
  const blueCard = page.locator('[data-route="de-blue"]')
  await expect(blueCard).toContainText('EUR 50,700')
  await expect(blueCard).toContainText('EUR 48,108.60')
  await expect(blueCard).toContainText('from 1 January 2027')
  await page.getByText('Not yet', { exact: true }).click()
  await expect(page.getByRole('status')).toHaveText('6 of 15 routes')
  await expect(blueCard).toHaveCount(0)
})

test('comparison filters by country and keeps the conditions folded with the badge in view', async ({ page }) => {
  await page.goto('/compare')
  await page.getByLabel('Country').selectOption('United Kingdom')
  await expect(page.getByRole('status')).toHaveText('1 of 15 routes')
  const route = page.locator('[data-route="uk-sw"]')
  await expect(route).toContainText('English at B2')
  await expect(route.getByText('Official').first()).toBeVisible()
  await expect(route.getByText('Eligible occupation codes only')).toBeHidden()
  await route.getByText('Conditions and sources').click()
  await expect(route.getByText('Eligible occupation codes only')).toBeVisible()
  await expect(route.locator('summary').getByText('Official')).toHaveCount(1)
  await expect(route.locator('details > ul > li').first().getByText('Official')).toHaveCount(0)

  await page.getByLabel('Country').selectOption('Denmark')
  await expect(page.locator('[data-route="dk-pay"]')).toContainText('Not confirmed')
})

test('a calculator links to its guide', async ({ page }) => {
  await page.goto('/canada')
  await page.getByRole('link', { name: 'Read the guide to this route' }).click()
  await expect(page).toHaveURL(/\/guides\/canada$/)
})

test('comparison drops an amount after its last day', async ({ page }) => {
  await page.clock.setFixedTime('2027-01-02T12:00:00Z')
  await page.goto('/compare')
  const blueCard = page.locator('[data-route="de-blue"]')
  await expect(blueCard).toContainText('EUR 53,100')
  await expect(blueCard).not.toContainText('EUR 50,700')
  await expect(blueCard).not.toContainText('from 1 January')
})

test('comparison does not call a pay rule absent when its last amount has ended', async ({ page }) => {
  await page.clock.setFixedTime('2028-01-02T12:00:00Z')
  await page.goto('/compare')
  await expect(page.locator('[data-route="nl-hsm"]')).toContainText('Not confirmed')
  await expect(page.locator('[data-route="au-189"]')).toContainText('No set amount')
})

test('fees follow the family, survive a reload and can be deleted', async ({ page }) => {
  await page.goto('/fees')
  const total = page.locator('[data-total]')
  await expect(total).toContainText('AUD 6,135')
  await page.getByLabel('My spouse or partner is coming with me').check()
  await expect(total).toContainText('AUD 9,205')
  await page.getByRole('main').getByText('Canada', { exact: true }).click()
  await expect(total).toContainText('CAD 3,350')
  await expect(page.locator('[data-funds]')).toContainText('CAD 19,001')
  await page.getByRole('main').getByText('Austria', { exact: true }).click()
  await expect(page.getByText('At least this much.')).toBeVisible()
  await page.reload()
  await expect(total).toContainText('AUD 9,205')
  await page.getByRole('button', { name: 'Delete my answers' }).click()
  await expect(total).toContainText('AUD 6,135')
})

test('state nomination fees show on the nominated visas only', async ({ page }) => {
  await page.goto('/fees')
  const states = page.locator('[data-states]')
  await expect(states).toBeHidden()
  await page.getByRole('main').getByText('Australia 190', { exact: true }).click()
  await expect(states.locator('dl > div', { hasText: 'Victoria' })).toContainText('AUD 180')
  await expect(states.locator('dl > div', { hasText: 'Victoria' })).toContainText('AUD 60')
  await expect(states.locator('dl > div', { hasText: 'New South Wales' })).toContainText('Not confirmed')
  await expect(page.locator('[data-total]')).toContainText('AUD 6,140')
})

test('dates move from coming up to past', async ({ page }) => {
  await page.goto('/dates')
  const next = page.locator('[data-group="next"]')
  await expect(next).toContainText('The new points test applies')
  await page.clock.setFixedTime('2027-07-02T12:00:00Z')
  await page.reload()
  await expect(next).toContainText('Nothing dated is published yet.')
  await expect(page.locator('[data-group="past"] li').first()).toContainText('The new points test applies')
})

test('lottery page gives the state and the official site', async ({ page }) => {
  await page.clock.setFixedTime('2027-01-12T12:00:00Z')
  await page.goto('/dv')
  await expect(page.locator('[data-state="not_open"]')).toHaveText('Not open yet, and no date announced')
  const ticket = page.locator('.ticket')
  await expect(ticket).toContainText('Both orders are paused')
  await expect(ticket).toContainText('by 8 January 2027 and 12 January 2027. These are not opening dates')
  await page.clock.setFixedTime('2027-01-13T12:00:00Z')
  await page.reload()
  await expect(ticket).not.toContainText('12 January 2027')
  await expect(page.getByRole('link', { name: 'Open the official site' })).toHaveAttribute('href', 'https://dvprogram.state.gov/')
})

test('lottery page says who can enter, with the numbers from the data', async ({ page }) => {
  await page.goto('/dv')
  const rules = page.locator('section', { has: page.getByRole('heading', { name: 'Who can enter' }) })
  await expect(rules).toContainText('USD 1')
  await expect(rules).toContainText('at most 55,000 visas a year')
  await expect(rules).toContainText('more than 7% of them')
  await expect(rules).toContainText('Secondary')
})
