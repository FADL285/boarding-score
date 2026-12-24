import { expect, test } from '@playwright/test'
import type { BrowserContext, Page, Route } from '@playwright/test'

// No real company is called. Every address outside the site is answered here or fails the test.
const key = `sk-or-v1-${'t'.repeat(40)}`
const cors = { 'access-control-allow-origin': '*' }
const chat = 'https://openrouter.ai/api/v1/chat/completions'
const answer = (text: string) => (route: Route) => route.fulfill({ headers: cors, json: { choices: [{ message: { content: text }, finish_reason: 'stop' }] } })

let seen: string[] = []
let unexpected: string[] = []
test.beforeEach(async ({ context }) => {
  seen = []
  unexpected = []
  // Some browsers offer their own model, which has its own form and tests.
  await context.addInitScript(() => Reflect.deleteProperty(window, 'LanguageModel'))
  context.on('request', request => seen.push(`${request.url()} ${JSON.stringify(request.headers())} ${request.postData() ?? ''}`))
  await context.route(url => url.hostname !== 'localhost', (route) => {
    unexpected.push(route.request().url())
    return route.abort()
  })
})
test.afterEach(() => {
  expect(unexpected).toEqual([])
  expect(seen.filter(request => request.startsWith('http://localhost') && request.includes(key))).toEqual([])
  expect(seen.filter(request => request.split(' ')[0]!.includes(key))).toEqual([])
})

const stored = (page: Page) => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))
async function connect(page: Page, remember = false): Promise<void> {
  await page.goto('/connect')
  if (remember) await page.getByLabel('Remember the key in this browser').check()
  await page.getByLabel('OpenRouter key').fill(key)
  await page.getByRole('button', { name: 'Use this key' }).click()
  await expect(page.getByRole('heading', { name: 'Connected to OpenRouter' })).toBeVisible()
}
/** Moves inside the page, so a key in memory survives. */
const openCanada = (page: Page) => page.getByRole('main').getByRole('link', { name: 'Canada' }).click()
async function askFirst(page: Page, text = 'What next?'): Promise<void> {
  await page.getByLabel('Your question').fill(text)
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await page.getByRole('button', { name: 'Agree and send' }).click()
}

test('a key stays in memory unless the visitor asks to remember it', async ({ page }) => {
  await connect(page)
  expect(await stored(page)).not.toContain(key)
  expect(await page.content()).not.toContain(key)
  await page.reload()
  await expect(page.getByLabel('OpenRouter key')).toHaveValue('')

  await connect(page, true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Connected to OpenRouter' })).toBeVisible()
  await page.getByRole('button', { name: 'Remove the key' }).click()
  await expect(page.getByLabel('OpenRouter key')).toBeVisible()
  expect(await stored(page)).not.toContain(key)
})

test('a key for another company is not accepted', async ({ page }) => {
  await page.goto('/connect')
  await page.getByText('OpenAI', { exact: true }).click()
  await page.getByLabel('OpenAI key').fill(key)
  await page.getByRole('button', { name: 'Use this key' }).click()
  await expect(page.getByRole('alert')).toContainText('belongs to another company')
})

test('nothing is sent before consent, and a reply shows no HTML and no unknown link', async ({ page, context }) => {
  let body = ''
  await context.route(chat, (route) => {
    body = route.request().postData() ?? ''
    return answer('You need **more points**.\n\n- <img src=x onerror=alert(1)>\n- [good](https://evil.example/)')(route)
  })
  await connect(page)
  await openCanada(page)
  await page.getByLabel('Your question').fill('What next?')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Send this to OpenRouter?' })).toContainText('passes the message to a company')
  expect(body).toBe('')
  await page.getByRole('button', { name: 'Do not send' }).click()
  expect(body).toBe('')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await page.getByRole('button', { name: 'Agree and send' }).click()

  const ask = page.locator('[data-ask]')
  await expect(ask.getByText('AI reply, not verified')).toBeVisible()
  await expect(ask.locator('b')).toHaveText('more points')
  await expect(ask.locator('img')).toHaveCount(0)
  await expect(ask.getByRole('link', { name: 'good' })).toHaveCount(0)
  await expect(ask).toContainText('<img src=x')
  expect(body).toContain('355')
  expect(body).toContain('What next?')
  expect(body).not.toContain(key)
})

test('a Google key comes with Google\'s conditions, and the question goes to Google only', async ({ page, context }) => {
  let sent = ''
  await context.route('https://generativelanguage.googleapis.com/**', (route) => {
    sent = route.request().url()
    return route.fulfill({ headers: cors, json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Try a language test.' }] } }] } })
  })
  await page.goto('/connect')
  await page.getByText('Google Gemini', { exact: true }).click()
  await expect(page.getByText('people may read them')).toBeVisible()
  await page.getByLabel('Google Gemini key').fill(`AIza${'k'.repeat(35)}`)
  await page.getByRole('button', { name: 'Use this key' }).click()
  await expect(page.getByRole('heading', { name: 'Connected to Google Gemini' })).toBeVisible()
  await openCanada(page)
  await page.getByLabel('Your question').fill('What next?')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('group', { name: 'Send this to Google Gemini?' })).toContainText('people may read them')
  expect(sent).toBe('')
  await page.getByRole('button', { name: 'Agree and send' }).click()
  await expect(page.locator('[data-ask]')).toContainText('Try a language test.')
  expect(sent).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent')
})

test('a refused key keeps the question and shows none of the company\'s text', async ({ page, context }) => {
  await context.route(chat, route => route.fulfill({ status: 401, headers: cors, json: { error: { message: `bad ${key}` } } }))
  await connect(page)
  await openCanada(page)
  await askFirst(page)
  await expect(page.getByRole('alert')).toContainText('refused the key')
  await expect(page.getByLabel('Your question')).toHaveValue('What next?')
  expect(await page.content()).not.toContain(key)
})

async function startSignIn(page: Page): Promise<URL> {
  let target = ''
  await page.context().route(url => url.href.startsWith('https://openrouter.ai/auth?'), (route) => {
    target = route.request().url()
    return route.fulfill({ contentType: 'text/html', body: 'sign in' })
  })
  await page.goto('/connect')
  await page.getByRole('button', { name: 'Connect with OpenRouter' }).click()
  await page.waitForURL('https://openrouter.ai/auth?**')
  return new URL(target)
}
const exchange = 'https://openrouter.ai/api/v1/auth/keys'
const back = (target: URL, code = 'c0de') => `/openrouter?code=${code}&state=${target.searchParams.get('state')}`

test('sign-in connects once, and the code leaves the address and the storage', async ({ page, context }) => {
  let exchanges = 0
  await context.route(exchange, (route) => {
    exchanges++
    return route.fulfill({ headers: cors, json: { key } })
  })
  const target = await startSignIn(page)
  expect(target.searchParams.get('callback_url')).toBe('http://localhost:8787/openrouter')
  await page.goto(back(target))
  await expect(page.getByRole('heading', { name: 'Connected to OpenRouter' })).toBeVisible()
  expect(page.url()).toBe('http://localhost:8787/connect')
  expect(await stored(page)).not.toMatch(/c0de|verifier|sk-or/)

  await page.goto(back(target))
  await expect(page.getByRole('alert')).toContainText('not completed')
  expect(exchanges).toBe(1)
})

test('sign-in is refused without a verifier, with another state, or after a cancel', async ({ page, context }) => {
  let exchanges = 0
  await context.route(exchange, (route) => {
    exchanges++
    return route.fulfill({ headers: cors, json: { key } })
  })
  await page.goto('/openrouter?code=c0de&state=x')
  await expect(page.getByRole('alert')).toContainText('not completed')
  await startSignIn(page)
  await page.goto('/openrouter?code=c0de&state=x')
  await expect(page.getByRole('alert')).toContainText('not completed')
  await startSignIn(page)
  await page.goto('/openrouter')
  await expect(page.getByRole('alert')).toContainText('not completed')
  expect(await stored(page)).not.toContain('verifier')
  expect(exchanges).toBe(0)
})

/** Until a held request is cancelled or answered. */
const settle = (page: Page, url: string) => Promise.race(['requestfailed', 'requestfinished'].map(event => page.waitForEvent(event as 'requestfailed', request => request.url() === url)))
async function eraseIn(context: BrowserContext): Promise<Page> {
  const other = await context.newPage()
  await other.goto('/connect')
  await other.getByRole('button', { name: 'Delete everything' }).click()
  await expect(other.getByText('Everything on this device is deleted.')).toBeVisible()
  return other
}

test('deleting in another tab ends a sign-in, before and during the exchange', async ({ page, context }) => {
  const target = await startSignIn(page)
  await eraseIn(context)
  await page.goto(back(target))
  await expect(page.getByRole('alert')).toContainText('not completed')

  let release = () => {}
  const held = new Promise<void>(resolve => release = resolve)
  await context.route(exchange, async (route) => {
    await held
    await route.fulfill({ headers: cors, json: { key } }).catch(() => {})
  })
  const second = await startSignIn(page)
  await Promise.all([page.waitForRequest(exchange), page.goto(back(second))])
  const settled = settle(page, exchange)
  await eraseIn(context)
  release()
  await settled
  await expect(page.getByLabel('OpenRouter key')).toBeVisible()
  expect(await stored(page)).not.toContain(key)
})

test('a key saved while another tab was deleting is not restored', async ({ page }) => {
  await connect(page, true)
  // The other tab wrote its mark, but this one saved the key just after.
  await page.evaluate(() => localStorage.setItem('boarding-score:deleted', '1'))
  await page.reload()
  await expect.poll(() => stored(page)).not.toContain(key)
  await expect(page.getByLabel('OpenRouter key')).toBeVisible()
})

test('deleting in another tab cancels a reply and clears the key, the chat and the answers', async ({ page, context }) => {
  let release = () => {}
  const held = new Promise<void>(resolve => release = resolve)
  await context.route(chat, async (route) => {
    await held
    await answer('Late reply')(route).catch(() => {})
  })
  await connect(page, true)
  await openCanada(page)
  await page.getByRole('button', { name: 'Get a provincial nomination' }).click()
  await Promise.all([page.waitForRequest(chat), askFirst(page)])
  const settled = settle(page, chat)
  await eraseIn(context)
  release()
  await settled
  const ask = page.locator('[data-ask]')
  await expect(ask.getByRole('link', { name: 'Connect your AI' })).toBeVisible()
  await expect(page.locator('[data-explain]')).toContainText('You have 355 points')
  await expect(ask).not.toContainText('Late reply')
  await expect(ask).not.toContainText('What next?')
  expect(await stored(page)).not.toMatch(/sk-or|canada/)
})

test('a page the browser brings back after a deletion starts again', async ({ page }) => {
  await connect(page)
  // The test browser keeps no cached pages, so the return and the missed event are imitated.
  await page.evaluate(() => localStorage.setItem('boarding-score:deleted', '1'))
  await Promise.all([
    page.waitForEvent('load'),
    page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))
    })
  ])
  await expect(page.getByLabel('OpenRouter key')).toBeVisible()
})

test('the visitor can stop a reply', async ({ page, context }) => {
  await context.route(chat, () => {})
  await connect(page)
  await openCanada(page)
  await askFirst(page)
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByLabel('Your question')).toHaveValue('What next?')
  await expect(page.getByRole('alert')).toHaveCount(0)
})
