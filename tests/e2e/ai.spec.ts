import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { BrowserContext, Page, Route } from '@playwright/test'
import draws from '../../data/draws.json' with { type: 'json' }

// No real company is called. Every address outside the site is answered here or fails the test.
const key = `sk-or-v1-${'t'.repeat(40)}`
const cors = { 'access-control-allow-origin': '*' }
const chat = 'https://openrouter.ai/api/v1/chat/completions'
const answer = (text: string) => (route: Route) => route.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n` })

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
async function openCanada(page: Page, first = async () => {}): Promise<void> {
  await page.getByRole('main').getByRole('link', { name: 'Canada' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Express Entry')
  await first()
  await page.getByRole('button', { name: 'Ask about this page' }).click()
}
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
    return route.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: `data: ${JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'Try a language test.' }] } }] })}\n\n` })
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
  expect(sent).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:streamGenerateContent?alt=sse')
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

test('sign-in connects once, and the code leaves the address and the storage', async ({ page, context, baseURL }) => {
  let exchanges = 0
  await context.route(exchange, (route) => {
    exchanges++
    return route.fulfill({ headers: cors, json: { key } })
  })
  const target = await startSignIn(page)
  expect(target.searchParams.get('callback_url')).toBe(`${baseURL}/openrouter`)
  await page.goto(back(target))
  await expect(page.getByRole('heading', { name: 'Connected to OpenRouter' })).toBeVisible()
  expect(page.url()).toBe(`${baseURL}/connect`)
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
  await openCanada(page, () => page.getByRole('button', { name: 'Get a provincial nomination' }).click())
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

test('the chat stays open between pages and always sends the open one', async ({ page, context }) => {
  const bodies: string[] = []
  await context.route(chat, (route) => {
    bodies.push(route.request().postData() ?? '')
    return answer(`Reply ${bodies.length}`)(route)
  })
  await connect(page)
  await openCanada(page)
  await page.getByRole('button', { name: 'How does my score compare with recent rounds?' }).click()
  await page.getByRole('button', { name: 'Agree and send' }).click()
  const ask = page.locator('[data-ask]')
  await expect(ask).toContainText('Reply 1')
  // The newest round, who it was for, and the gap already worked out.
  const { cutoff } = draws.rounds[0]!
  expect(bodies[0]).toContain(`Researchers. Round 461, 17 December 2026. Invitations: ${draws.rounds[0]!.invitations}. Lowest score: ${cutoff}. My 355 is ${cutoff - 355} points below it.`)
  // The guide and the fees of the same country, for general questions.
  expect(bodies[0]).toContain('Right of permanent residence')

  // On a phone the chat covers the page, so the visitor closes it first.
  await page.getByRole('button', { name: 'Close the chat' }).click()
  await page.getByRole('navigation').getByRole('link', { name: 'US lottery' }).click()
  await expect(page).toHaveURL('/dv')
  await page.getByRole('button', { name: 'Ask about this page' }).click()
  await expect(ask).toContainText('Knows the text of this page')
  await expect(ask).toContainText('Reply 1')
  await page.getByLabel('Your question').fill('Can I enter now?')
  await page.keyboard.press('Enter')
  await expect(ask).toContainText('Reply 2')
  expect(bodies[1]).toContain('Who can enter')
  expect(bodies[1]).not.toContain('Researchers. Round')
  await page.getByRole('button', { name: 'New chat' }).click()
  await expect(ask).not.toContainText('Reply 1')
})

for (const path of ['/canada', '/ar/dv']) {
  test(`${path}: the chat opens without a key, passes axe and closes with Escape`, async ({ page }) => {
    await page.goto(path)
    const button = page.locator('[data-ask] > button')
    await button.click()
    const panel = page.locator('[data-ask] dialog')
    await expect(panel.getByRole('link')).toBeVisible()
    await expect(panel).toHaveCSS('opacity', '1')
    expect((await new AxeBuilder({ page }).include('[data-ask]').analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expect(button).toBeFocused()
  })
}

test('a chat replaced before its first word leaves the new one empty', async ({ page, context }) => {
  await context.route(chat, () => new Promise(() => {}))
  await connect(page)
  await openCanada(page)
  await Promise.all([page.waitForRequest(chat), askFirst(page)])
  await page.getByRole('button', { name: 'New chat' }).click()
  await expect(page.getByLabel('Your question')).toHaveValue('')
  await expect(page.locator('[data-ask]')).not.toContainText('What next?')
})

test('the chat is told who made the site and that a date in the text is not an update', async ({ page, context }) => {
  let sent = ''
  await context.route(chat, (route) => {
    sent = route.request().postDataJSON().messages[1].content
    return answer('Mohamed Fadl made it.')(route)
  })
  await connect(page)
  await openCanada(page)
  await askFirst(page)
  await expect(page.locator('[data-ask]')).toContainText('Mohamed Fadl made it.')
  for (const text of ['Mohamed Fadl designed and built it', 'https://fadl.info/', 'https://github.com/FADL285)', 'never the date the site was updated']) expect(sent).toContain(text)
})

for (const [path, question, rules] of [
  ['/ar/canada', 'Who made this site?', ['وليست لغة الصفحة', 'If my question is in English, answer in English', 'إذا طلبتُ لغة معينة']],
  ['/canada', 'مين عامل الموقع؟', ['not of the page', 'If I ask in Arabic, answer in Arabic', 'If I ask for a particular language']]
] as const) {
  test(`on ${path} the model is told to answer in the language of the question`, async ({ page, context }) => {
    let sent: { role: string, content: string }[] = []
    await context.route(chat, (route) => {
      sent = route.request().postDataJSON().messages
      return answer('A reply')(route)
    })
    await connect(page, true)
    await page.goto(path)
    await page.locator('[data-ask] > button').click()
    await page.locator('[data-ask] textarea').fill(question)
    await page.keyboard.press('Enter')
    await page.getByRole('button', { name: /^(Agree and send|أوافق وأرسل)$/ }).click()
    await expect(page.locator('[data-ask]')).toContainText('A reply')
    for (const rule of rules) expect(sent[0]!.content).toContain(rule)
    expect(sent[0]!.content).not.toContain('واكتب كل كلمة بالعربية')
    expect(sent.at(-1)!.content).toBe(question)
  })
}

test('an account without credit is offered the free models, and the choice is kept', async ({ page, context }) => {
  const models: string[] = []
  await context.route(chat, (route) => {
    const { model = 'quick' } = route.request().postDataJSON()
    models.push(model)
    return model === 'quick' ? answer('A free reply')(route) : route.fulfill({ status: 402, headers: cors, json: { error: { code: 402 } } })
  })
  await connect(page)
  await openCanada(page)
  await askFirst(page)
  const ask = page.locator('[data-ask]')
  await expect(ask).toContainText('Claude Sonnet 5.6 is a paid model')
  await ask.getByRole('button', { name: 'Ask the free models instead' }).click()
  // Free hosts may keep what they receive, so the visitor agrees again.
  await expect(ask).toContainText('may keep what you send')
  expect(models).toHaveLength(1)
  await ask.getByRole('button', { name: 'Agree and send' }).click()
  await expect(ask).toContainText('A free reply')
  await expect(ask).toContainText('What next?')
  expect(models[1]).toBe('quick')

  await connect(page)
  await expect(page.getByRole('radio', { name: 'Free models' })).toBeChecked()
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

const events = (...items: object[]) => (route: Route) => route.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream' }, body: items.map(item => `data: ${JSON.stringify({ choices: [item] })}\n\n`).join('') })

test('a model can open another page, and its thinking is there to read', async ({ page, context }) => {
  const bodies: { messages: { role: string, content: string }[] }[] = []
  await context.route(chat, (route) => {
    bodies.push(route.request().postDataJSON())
    return bodies.length === 1
      ? events({ delta: { reasoning: 'They ask about the lottery.' } }, { delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'read_page', arguments: '{"page":"dv"}' } }] }, finish_reason: 'tool_calls' })(route)
      : answer('Not open yet. [Official site](https://dvprogram.state.gov/)')(route)
  })
  await connect(page)
  await openCanada(page)
  await askFirst(page, 'Is the US lottery open?')
  const ask = page.locator('[data-ask]')
  await expect(ask).toContainText('Not open yet.')
  // The link comes from the page the model opened, not from the one on screen.
  await expect(ask.getByRole('link', { name: 'Official site' })).toBeVisible()
  expect(bodies[1]!.messages.at(-1)).toMatchObject({ role: 'tool', tool_call_id: 'c1', content: expect.stringContaining('Who can enter') })
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)

  await ask.getByText('How it got here').click()
  await expect(ask).toContainText('They ask about the lottery.')
  await expect(ask).toContainText('Opened: US Diversity Visa lottery')
  expect((await new AxeBuilder({ page }).include('[data-ask]').analyze()).violations).toEqual([])
})

test('the fees page tells a model the savings each country asks for', async ({ page, context }) => {
  const bodies: { messages: { content: string }[] }[] = []
  await context.route(chat, (route) => {
    bodies.push(route.request().postDataJSON())
    return bodies.length === 1
      ? events({ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'read_page', arguments: '{"page":"fees"}' } }] }, finish_reason: 'tool_calls' })(route)
      : answer('Read it.')(route)
  })
  await connect(page)
  await openCanada(page)
  await askFirst(page)
  await expect(page.locator('[data-ask]')).toContainText('Read it.')
  const savings = bodies[1]!.messages.at(-1)!.content.split('## Savings to show')[1]!
  for (const country of ['Canada', 'Germany', 'Austria', 'Australia']) expect(savings).toContain(`- ${country}`)
  expect(savings).toMatch(/Germany, One person, each month in \d{4}: (EUR|€|Not confirmed).*\]\(https:/)
})

for (const [path, connected] of [['canada', 'Canada'], ['australia', 'Australia'], ['austria', 'Austria'], ['germany', 'Germany']] as const) {
  test(`${path}: a model gets plain words, and never the birth date`, async ({ page, context }) => {
    let sent = ''
    await context.route(chat, (route) => {
      sent = route.request().postDataJSON().messages[1].content
      return answer('Fine.')(route)
    })
    await connect(page)
    await page.getByRole('main').getByRole('link', { name: connected }).first().click()
    await page.getByText('Use my birth date instead').click()
    await page.getByLabel('Birth date').fill('1991-02-03')
    await page.getByLabel('Birth date').blur()
    await page.getByRole('button', { name: 'Ask about this page' }).click()
    await askFirst(page)
    await expect(page.locator('[data-ask]')).toContainText('Fine.')
    expect(sent).toMatch(/My age in this result: 3\d\./)
    expect(sent).not.toMatch(/1991|3 February/)
    const words = sent.replace(/\(https:[^)]*\)/g, '')
    // Names from the code, and what is left of raw data.
    expect(words.match(/\b[a-z]+[A-Z]\w*|\b[a-z]+_[a-z_]+|undefined|\bnull\b|\[object/g)).toBeNull()
  })
}

test('Stop works while the guide is still loading', async ({ page, context }) => {
  await context.route(chat, answer('Fine.'))
  await connect(page)
  await openCanada(page)
  await askFirst(page)
  const ask = page.locator('[data-ask]')
  await expect(ask).toContainText('Fine.')
  await page.route('**/guides/canada', () => {})
  await page.getByLabel('Your question').fill('And now?')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Stop' }).click()
  await expect(page.getByLabel('Your question')).toHaveValue('And now?')
  await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled()
})

test('nothing can be agreed to before it is there to read', async ({ page, context }) => {
  await context.route(chat, answer('Fine.'))
  let release = () => {}
  const held = new Promise<void>(resolve => release = resolve)
  await page.route('**/guides/canada', async (route) => {
    await held
    await route.continue()
  })
  await connect(page)
  await openCanada(page)
  await page.getByLabel('Your question').fill('What next?')
  await page.keyboard.press('Enter')
  const agree = page.getByRole('button', { name: 'Agree and send' })
  await expect(agree).toBeDisabled()
  release()
  await expect(agree).toBeEnabled()
  await agree.click()
  await expect(page.locator('[data-ask]')).toContainText('Fine.')
})

for (const prefix of ['', '/ar']) {
  test(`the chat button keeps one place on every page${prefix && ' in Arabic'}, clear of the score`, async ({ page }) => {
    const button = page.locator('[data-ask] > button')
    const places = new Set<string>()
    for (const path of ['', '/canada', '/australia', '/austria', '/germany', '/fees', '/dv', '/compare', '/dates', '/guides', '/connect', '/privacy']) {
      await page.goto(`${prefix}${path}` || '/')
      await expect(button).toBeVisible()
      places.add(JSON.stringify(await button.boundingBox()))
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      const bar = page.locator('[data-score-bar]')
      if (await bar.count()) {
        await expect(bar).toBeVisible()
        const area = (await button.boundingBox())!
        for (const score of await bar.locator('span').all()) {
          const box = (await score.boundingBox())!
          expect(box.x + box.width <= area.x || box.x >= area.x + area.width).toBe(true)
        }
      }
      places.add(JSON.stringify(await button.boundingBox()))
    }
    expect([...places]).toHaveLength(1)
  })
}

test('each build keeps its files in a folder of its own, so a cached one never mixes with the next', async ({ page }) => {
  await page.goto('/ar/canada')
  const files = await page.evaluate(() => performance.getEntriesByType('resource').map(({ name }) => new URL(name).pathname).filter(path => /\.(js|css)$/.test(path)))
  expect(files.length).toBeGreaterThan(1)
  expect(new Set(files.map(file => /^\/_nuxt\/\w+\//.exec(file)?.[0])).size).toBe(1)
  expect(files[0]).toMatch(/^\/_nuxt\/\w+\/[^/]+$/)
})
