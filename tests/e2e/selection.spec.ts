import AxeBuilder from '@axe-core/playwright'
import { devices, expect, test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

// No real company is called.
const key = `sk-or-v1-${'t'.repeat(40)}`
const cors = { 'access-control-allow-origin': '*' }
const company = 'https://openrouter.ai/api/v1/chat/completions'
let questions: string[] = []

test.beforeEach(async ({ context }) => {
  questions = []
  await context.addInitScript(() => Reflect.deleteProperty(window, 'LanguageModel'))
  await context.route(url => url.hostname !== 'localhost', route => route.abort())
  await context.route(company, (route) => {
    questions.push(route.request().postDataJSON().messages.at(-1).content)
    return route.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: 'A valid offer is a real one.' }, finish_reason: 'stop' }] })}\n\n` })
  })
})

async function connected(page: Page, country = 'Canada'): Promise<void> {
  await page.goto('/connect')
  await page.getByLabel('OpenRouter key').fill(key)
  await page.getByRole('button', { name: 'Use this key' }).click()
  await page.getByRole('main').getByRole('link', { name: country }).first().click()
  await expect(page.getByRole('main').getByRole('group').first()).toBeVisible()
}
/** Drags the mouse over the element's first line of text. */
async function drag(page: Page, target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded()
  await target.evaluate(element => element.scrollIntoView({ block: 'center' }))
  const line = await target.evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const { x, y, width, height } = [...range.getClientRects()].find(rect => rect.width > 20)!
    return { x, y: y + height / 2, width }
  })
  await page.mouse.move(line.x + 1, line.y)
  await page.mouse.down()
  await page.mouse.move(line.x + line.width - 1, line.y, { steps: 6 })
  await page.mouse.up()
}
const select = (target: Locator): Promise<void> => target.evaluate((element) => {
  element.scrollIntoView({ block: 'center' })
  getSelection()!.selectAllChildren(element)
})
const answers = (page: Page) => page.locator('main input').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).checked))
const button = (page: Page) => page.locator('[data-ask-selection]').getByRole('button', { name: 'Ask about this' })
const box = (page: Page) => page.getByLabel('Your question about the selected text')
const chat = (page: Page) => page.locator('[data-ask] dialog')

for (const path of ['/canada', '/ar/canada']) {
  test(`${path}: selecting a question shows the button above it, inside the screen, and changes no answer`, async ({ page }) => {
    await page.goto(path)
    const legend = page.locator('main legend').nth(1)
    await expect(page.locator('[data-ask]')).toBeAttached()
    const before = await answers(page)
    await drag(page, legend)
    const area = page.locator('[data-ask-selection]')
    await expect(area).toBeVisible()
    const [mine, text] = [(await area.boundingBox())!, (await legend.boundingBox())!]
    expect(mine.y + mine.height).toBeLessThanOrEqual(text.y + 2)
    expect(mine.x).toBeGreaterThanOrEqual(0)
    expect(mine.x + mine.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    await area.getByRole('button').click()
    await expect(area.getByRole('textbox')).toBeFocused()
    await expect(area).toHaveCSS('opacity', '1')
    const open = (await area.boundingBox())!
    expect(open.x).toBeGreaterThanOrEqual(0)
    expect(open.x + open.width).toBeLessThanOrEqual(page.viewportSize()!.width)
    expect((await new AxeBuilder({ page }).include('[data-ask-selection]').analyze()).violations).toEqual([])
    expect(await answers(page)).toEqual(before)
  })
}

test('the question goes to the chat with the selected text, after consent', async ({ page }) => {
  await connected(page)
  const legend = page.locator('main legend').nth(1)
  const text = (await legend.innerText()).trim()
  await select(legend)
  await button(page).click()
  await box(page).fill('What does it mean?')
  await page.keyboard.press('Enter')
  await expect(chat(page)).toContainText('any page text you selected')
  await expect(chat(page).locator('.chat-quote')).toHaveText(text)
  expect(questions).toEqual([])
  await page.getByRole('button', { name: 'Agree and send' }).click()
  await expect(chat(page)).toContainText('A valid offer is a real one.')
  expect(questions).toEqual([`> ${text}\n\nWhat does it mean?`])
  // Shown with its question, and gone from the field.
  await expect(chat(page).locator('.chat-quote')).toHaveCount(1)
  await expect(page.locator('[data-ask-selection]')).toHaveCount(0)
  expect((await new AxeBuilder({ page }).include('[data-ask]').analyze()).violations).toEqual([])
  await page.getByLabel('Your question', { exact: true }).fill('And now?')
  await page.keyboard.press('Enter')
  await expect.poll(() => questions[1]).toBe('And now?')
})

test('Escape goes back one step at a time, and a started question survives a click outside', async ({ page }) => {
  await page.goto('/canada')
  await expect(page.locator('[data-ask]')).toBeAttached()
  await select(page.locator('main legend').nth(1))
  await button(page).click()
  await box(page).fill('Wait')
  await page.locator('h1').click()
  await expect(box(page)).toHaveValue('Wait')
  await box(page).press('Escape')
  await expect(button(page)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-ask-selection]')).toHaveCount(0)
})

test('nothing is offered for fields, the chat, the footer, or text that gives away a birth date', async ({ page }) => {
  await connected(page, 'Austria')
  const offered = page.locator('[data-ask-selection]')
  await page.getByText('Use my birth date instead').click()
  await page.getByLabel('Birth date').fill('1991-02-03')
  await page.getByLabel('Birth date').blur()
  const dated = page.locator('main p[data-not-sent="birth"]').first()
  await expect(dated).toBeVisible()
  for (const target of [dated, page.locator('main'), page.locator('footer')]) {
    await select(target)
    await page.waitForTimeout(100)
    await expect(offered).toHaveCount(0)
  }
  await select(page.locator('main legend').first())
  await expect(offered).toBeVisible()
  await page.locator('[data-ask] > button').click()
  await page.getByLabel('Your question', { exact: true }).fill('My own words')
  await page.getByLabel('Your question', { exact: true }).selectText()
  await page.waitForTimeout(100)
  await expect(offered).toHaveCount(0)
})

test('a selection that runs into the footer is not offered, unless it only touches it', async ({ page }) => {
  await page.goto('/canada')
  await expect(page.locator('[data-ask]')).toBeAttached()
  const until = (index: number): Promise<void> => page.evaluate((index) => {
    const line = [...document.querySelectorAll('main p')].at(-1)!
    const words = [...document.querySelectorAll('footer *')].filter(element => !element.children.length && element.textContent?.trim())
    getSelection()!.setBaseAndExtent(line, 0, words[index]!, 0)
  }, index)
  await until(0)
  await expect(button(page)).toBeVisible()
  await until(1)
  await expect(button(page)).toHaveCount(0)
})

test('a failed question comes back with its own text, not with a newer selection', async ({ page, context }) => {
  await connected(page)
  let fail = (): void => {}
  await context.route(company, async (route) => {
    await new Promise<void>(resolve => fail = resolve)
    await route.fulfill({ status: 500, headers: cors, body: '{}' })
  })
  const [first, second] = [page.locator('main legend').nth(1), page.locator('main legend').nth(2)]
  const text = (await first.innerText()).trim()
  await select(first)
  await button(page).click()
  await box(page).fill('What does it mean?')
  await page.keyboard.press('Enter')
  const sent = page.waitForRequest(company)
  await page.getByRole('button', { name: 'Agree and send' }).click()
  await sent
  await page.evaluate(() => document.querySelector<HTMLDialogElement>('[data-ask] dialog')!.close())
  await select(second)
  await page.locator('[data-ask] > button').focus()
  await page.keyboard.press('Enter')
  await expect(chat(page).locator('form .chat-quote')).toHaveText((await second.innerText()).trim())
  fail()
  await expect(page.getByLabel('Your question', { exact: true })).toHaveValue('What does it mean?')
  await expect(chat(page).locator('form .chat-quote')).toHaveText(text)
})

test('a very long selection is cut, and says so', async ({ page }) => {
  await page.goto('/guides/canada')
  await expect(page.locator('[data-ask]')).toBeAttached()
  await select(page.locator('main'))
  await page.locator('[data-ask] > button').focus()
  await page.keyboard.press('Enter')
  const quote = (await chat(page).locator('.chat-quote').textContent())!.trim()
  expect(quote.length).toBeLessThanOrEqual(1002)
  expect(quote).toMatch(/ …$/)
})

test('without a connected AI the question waits, through a sign-in too', async ({ page, context }) => {
  let target = ''
  await context.route(url => url.href.startsWith('https://openrouter.ai/auth?'), (route) => {
    target = route.request().url()
    return route.fulfill({ contentType: 'text/html', body: 'sign in' })
  })
  await context.route('https://openrouter.ai/api/v1/auth/keys', route => route.fulfill({ headers: cors, json: { key } }))
  await page.goto('/canada')
  await expect(page.locator('[data-ask]')).toBeAttached()
  await select(page.locator('main legend').nth(1))
  await button(page).click()
  await box(page).fill('What does it mean?')
  await page.keyboard.press('Enter')
  await expect(chat(page)).toContainText('This waits here until you connect your AI.')
  await expect(chat(page)).toContainText('What does it mean?')
  await chat(page).getByRole('link', { name: 'Connect your AI' }).click()
  await page.getByRole('button', { name: 'Connect with OpenRouter' }).click()
  await page.waitForURL('https://openrouter.ai/auth?**')
  await page.goto(`/openrouter?code=c0de&state=${new URL(target).searchParams.get('state')}`)
  await page.getByRole('button', { name: 'Open the chat' }).click()
  await expect(page.getByLabel('Your question', { exact: true })).toHaveValue('What does it mean?')
  await expect(chat(page).locator('.chat-quote')).toBeVisible()
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).not.toContain('What does it mean?')
  expect(questions).toEqual([])
})

test.describe('on a touch screen', () => {
  const { viewport, userAgent, hasTouch, isMobile, deviceScaleFactor } = devices['Pixel 7']
  test.use({ viewport, userAgent, hasTouch, isMobile, deviceScaleFactor })

  test('the chat button takes the selection, and nothing covers the phone\'s own menu', async ({ page }) => {
    await connected(page)
    const legend = page.locator('main legend').nth(1)
    const text = (await legend.innerText()).trim()
    await legend.tap()
    await select(legend)
    const ask = page.locator('[data-ask] > button')
    await expect(ask).toHaveText('Ask about this')
    await expect(page.locator('[data-ask-selection]')).toHaveCount(0)
    // Safari clears the selection at the touch, before the click.
    await ask.evaluate(element => element.addEventListener('pointerdown', () => getSelection()!.removeAllRanges()))
    await ask.tap()
    await expect(chat(page).locator('.chat-quote')).toHaveText(text)
    await page.getByRole('button', { name: 'Explain this to me in simple words' }).tap()
    await page.getByRole('button', { name: 'Agree and send' }).tap()
    await expect.poll(() => questions).toEqual([`> ${text}\n\nExplain this to me in simple words`])
  })
})
