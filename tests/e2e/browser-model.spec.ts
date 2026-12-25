import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

type Setup = { state: 'unavailable' | 'downloadable' | 'available', fails?: 'QuotaExceededError' | 'NetworkError', waits?: boolean }

/** Stands in for the browser's model, which test browsers do not have. */
async function pretend(page: Page, setup: Setup): Promise<void> {
  await page.addInitScript(({ state, fails, waits }: Setup) => {
    let now: string = state
    const log: string[] = []
    const wait = (signal: AbortSignal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)))
    Object.assign(window, { modelLog: log, LanguageModel: {
      availability: async () => now,
      create: async ({ initialPrompts, monitor, signal }: { initialPrompts: { content: string }[], monitor: (target: EventTarget) => void, signal: AbortSignal }) => {
        log.push(navigator.userActivation.isActive ? 'clicked' : 'not clicked', initialPrompts[0]!.content)
        const target = new EventTarget()
        monitor(target)
        target.dispatchEvent(new ProgressEvent('downloadprogress', { loaded: 0.4, total: 1 }))
        if (fails === 'NetworkError') throw new DOMException('', fails)
        if (waits) await wait(signal)
        now = 'available'
        return {
          prompt: async (text: string) => {
            log.push(text)
            if (fails) throw new DOMException('', fails)
            return 'Raise your **English** first. <img src=x onerror=alert(1)>'
          },
          destroy: () => log.push('destroyed')
        }
      }
    } })
  }, setup)
}
const area = (page: Page) => page.locator('[data-browser-model]')
const log = (page: Page) => page.evaluate(() => (window as unknown as { modelLog: string[] }).modelLog)

test('the browser model downloads only after a click, and gets the result and rules', async ({ page }) => {
  await pretend(page, { state: 'downloadable' })
  await page.goto('/canada')
  await expect(area(page).getByText('22 GB')).toBeVisible()
  expect(await log(page)).toEqual([])
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await area(page).getByLabel('Your question for this model').fill('What next?')
  await area(page).getByRole('button', { name: 'Download the model and ask' }).click()
  await expect(area(page).locator('b')).toHaveText('English')
  await expect(area(page).locator('img')).toHaveCount(0)
  await expect(area(page).getByRole('button', { name: 'Send' })).toBeVisible()
  const [clicked, instructions, sent, end] = await log(page)
  expect(clicked).toBe('clicked')
  expect(instructions).toContain('Do not recalculate the score')
  expect(sent).toContain('## Rules used')
  expect(sent).toMatch(/What next\?$/)
  expect(end).toBe('destroyed')
})

test('a download can be stopped and the question stays', async ({ page }) => {
  await pretend(page, { state: 'downloadable', waits: true })
  await page.goto('/germany')
  await area(page).getByLabel('Your question for this model').fill('What next?')
  await area(page).getByRole('button', { name: 'Download the model and ask' }).click()
  await expect(area(page).getByRole('progressbar', { name: 'Downloading the model' })).toBeVisible()
  await area(page).getByRole('button', { name: 'Stop' }).click()
  await expect(area(page).getByLabel('Your question for this model')).toHaveValue('What next?')
  await expect(area(page).getByRole('progressbar')).toBeHidden()
  await expect(area(page).getByRole('alert')).toBeHidden()
})

for (const [fails, message] of [['QuotaExceededError', 'too long for this model'], ['NetworkError', 'The download failed']] as const) {
  test(`${fails} has its own message`, async ({ page }) => {
    await pretend(page, { state: 'available', fails })
    await page.goto('/austria')
    await area(page).getByLabel('Your question for this model').fill('What next?')
    await area(page).getByRole('button', { name: 'Send' }).click()
    await expect(area(page).getByRole('alert')).toContainText(message)
    await expect(area(page).getByLabel('Your question for this model')).toHaveValue('What next?')
  })
}

test('deleting everything in another tab stops the question and clears it', async ({ page, context }) => {
  await pretend(page, { state: 'downloadable', waits: true })
  await page.goto('/germany')
  await area(page).getByLabel('Your question for this model').fill('What next?')
  await area(page).getByRole('button', { name: 'Download the model and ask' }).click()
  await expect(area(page).getByRole('button', { name: 'Stop' })).toBeVisible()

  const other = await context.newPage()
  await other.goto('/connect')
  await other.getByRole('button', { name: 'Delete everything' }).click()
  await expect(area(page).getByRole('button', { name: 'Stop' })).toBeHidden()
  await expect(area(page).getByLabel('Your question for this model')).toHaveValue('')
})

test('the browser model is hidden in Arabic', async ({ page }) => {
  await pretend(page, { state: 'available' })
  await page.goto('/ar/canada')
  await expect(page.locator('[data-ask] > button')).toBeVisible()
  await expect(area(page)).toHaveCount(0)
})

test('the browser model is hidden on a device that cannot run it', async ({ page }) => {
  await pretend(page, { state: 'unavailable' })
  await page.goto('/canada')
  await expect(page.locator('[data-ask] > button')).toBeVisible()
  await expect(area(page)).toHaveCount(0)
})
