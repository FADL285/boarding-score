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
  await page.getByText('Canada', { exact: true }).click()
  await expect(total).toContainText('CAD 3,350')
  await expect(page.locator('[data-funds]')).toContainText('CAD 19,001')
  await page.getByText('Austria', { exact: true }).click()
  await expect(page.getByText('At least this much.')).toBeVisible()
  await page.reload()
  await expect(total).toContainText('AUD 9,205')
  await page.getByRole('button', { name: 'Delete my answers' }).click()
  await expect(total).toContainText('AUD 6,135')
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
  await page.goto('/dv')
  await expect(page.locator('[data-state="closed"]')).toHaveText('Closed, with no known date')
  await expect(page.getByRole('link', { name: 'Open the official site' })).toHaveAttribute('href', 'https://dvprogram.state.gov/')
})
