import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import type { BrowserContext, Locator, Page, Route } from '@playwright/test'

// No real company is called.
const key = `sk-or-v1-${'t'.repeat(40)}`
const chat = 'https://openrouter.ai/api/v1/chat/completions'
const headers = { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' }
const answer = (text: string, thought = '') => (route: Route) => route.fulfill({ headers, body: `data: ${JSON.stringify({ choices: [{ delta: { content: text, reasoning: thought }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n` })

test.beforeEach(async ({ context }) => {
  await context.addInitScript(() => Reflect.deleteProperty(window, 'LanguageModel'))
  await context.route(url => url.hostname !== 'localhost', route => route.abort())
})

const ask = (page: Page): Locator => page.locator('[data-ask]')
const records = (page: Page) => page.evaluate(() => new Promise<{ id: string, turns: { text: string, cut?: boolean }[] }[]>((resolve, reject) => {
  const opening = indexedDB.open('boarding-score', 1)
  opening.onerror = () => reject(opening.error)
  opening.onsuccess = () => {
    const all = opening.result.transaction('chats').objectStore('chats').getAll()
    all.onsuccess = () => {
      opening.result.close()
      resolve(all.result)
    }
  }
}))
async function open(page: Page, path = '/canada'): Promise<void> {
  await page.goto(path)
  await page.locator('[data-ask] > button').click()
}
/** Connects with a remembered key, so a reload can go on. */
async function start(page: Page, path = '/canada'): Promise<void> {
  await page.goto('/connect')
  await page.getByLabel('Remember the key in this browser').check()
  await page.getByLabel('OpenRouter key').fill(key)
  await page.getByRole('button', { name: 'Use this key' }).click()
  await expect(page.getByRole('heading', { name: 'Connected to OpenRouter' })).toBeVisible()
  await open(page, path)
}
/** The first question after each page load needs a yes. */
async function send(page: Page, text: string, agree = true): Promise<void> {
  await page.getByLabel('Your question').fill(text)
  await page.keyboard.press('Enter')
  if (agree) await page.getByRole('button', { name: 'Agree and send' }).click()
}
async function eraseIn(context: BrowserContext): Promise<void> {
  const other = await context.newPage()
  await other.goto('/connect')
  await other.getByRole('button', { name: 'Delete everything' }).click()
  await expect(other.getByText('Everything on this device is deleted.')).toBeVisible()
}

test('a chat comes back after a new chat and a reload, and goes on with the open page', async ({ page, context }) => {
  const bodies: string[] = []
  await context.route(chat, (route) => {
    bodies.push(route.request().postData() ?? '')
    return answer(`Reply ${bodies.length}`, 'Secret thinking')(route)
  })
  await start(page)
  await send(page, 'First question')
  await expect(ask(page)).toContainText('Reply 1')
  await page.getByRole('button', { name: 'New chat' }).click()
  await send(page, 'Second question', false)
  await expect(ask(page)).toContainText('Reply 2')
  await expect.poll(async () => (await records(page)).length).toBe(2)
  const saved = JSON.stringify(await records(page))
  expect(saved).toContain('First question')
  expect(saved).not.toMatch(/sk-or|Secret thinking|Right of permanent residence/)

  await open(page, '/dv')
  await page.getByRole('button', { name: /^First question/ }).click()
  await expect(ask(page)).toContainText('Reply 1')
  await expect(ask(page).locator('[data-earlier]')).toContainText('may have changed since')
  await expect(ask(page).getByRole('link', { name: 'Open the page it was about' })).toHaveAttribute('href', '/canada')
  await expect(page.getByRole('region', { name: 'Chat' })).toBeFocused()
  await send(page, 'Third question')
  await expect(ask(page)).toContainText('Reply 3')
  expect(bodies[2]).toContain('First question')
  expect(bodies[2]).toContain('Who can enter')
  await expect.poll(async () => (await records(page)).map(({ turns }) => turns.length).sort()).toEqual([2, 4])
})

test('a past chat can be read without a key, deleted, and taken back', async ({ page, context }) => {
  await context.route(chat, answer('A kept reply'))
  await start(page)
  await send(page, 'Keep me')
  await expect(ask(page)).toContainText('A kept reply')
  await expect.poll(async () => (await records(page)).length).toBe(1)
  await page.goto('/connect')
  await page.getByRole('button', { name: 'Remove the key' }).click()
  await open(page)
  await page.getByRole('button', { name: /^Keep me/ }).click()
  await expect(ask(page)).toContainText('A kept reply')
  await expect(ask(page).getByRole('link', { name: 'Connect your AI' })).toBeVisible()

  await page.getByRole('button', { name: 'Past chats' }).click()
  await expect(page.getByRole('button', { name: 'Back to the chat' })).toBeFocused()
  await expect(ask(page)).toContainText('Open now')
  expect((await new AxeBuilder({ page }).include('[data-ask]').analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Delete the chat: Keep me' }).click()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused()
  expect(await records(page)).toEqual([])
  expect((await new AxeBuilder({ page }).include('[data-ask]').analyze()).violations).toEqual([])
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: /^Keep me/ })).toBeFocused()
  expect(await records(page)).toHaveLength(1)
  await page.getByRole('button', { name: 'Delete the chat: Keep me' }).click()
  await page.getByRole('button', { name: 'Back to the chat' }).click()
  await expect(ask(page)).not.toContainText('A kept reply')
  await page.reload()
  expect(await records(page)).toEqual([])
})

test('a question about selected text comes back with that text', async ({ page, context }) => {
  await context.route(chat, answer('About that text'))
  await start(page)
  await page.getByRole('button', { name: 'Close the chat' }).click()
  const heading = page.getByRole('heading', { level: 1 })
  await heading.evaluate(element => getSelection()!.selectAllChildren(element))
  // The keyboard's way: the chat button takes the selection.
  await page.waitForTimeout(400)
  await page.locator('[data-ask] > button').focus()
  await page.keyboard.press('Enter')
  const quote = ask(page).locator('.chat-quote')
  await expect(quote).toBeVisible()
  const text = (await quote.textContent())!.trim()
  await send(page, 'What does this mean?')
  await expect(ask(page)).toContainText('About that text')
  await expect.poll(async () => JSON.stringify(await records(page))).toContain(`"quote":${JSON.stringify(text)}`)
  await open(page)
  await page.getByRole('button', { name: /^What does this mean/ }).click()
  await expect(quote).toHaveText(text)
})

/** Real streaming, which a routed reply cannot do: the first words arrive and the rest never does. */
const halfReply = (): void => {
  const real = window.fetch
  window.fetch = (input, init) => !String(input instanceof Request ? input.url : input).startsWith('https://openrouter.ai')
    ? real(input, init)
    : Promise.resolve(new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ choices: [{ delta: { content: 'Half a reply' } }] })}\n\n`))
          init?.signal?.addEventListener('abort', () => controller.error(init.signal!.reason))
        }
      }), { headers: { 'content-type': 'text/event-stream' } }))
}

test('a page that closes halfway keeps the part that came', async ({ page, context }) => {
  await context.addInitScript(halfReply)
  await start(page)
  await send(page, 'Will it finish?')
  await expect(ask(page)).toContainText('Half a reply')
  await expect.poll(async () => (await records(page))[0]?.turns[1]).toMatchObject({ text: 'Half a reply', cut: true })
  await open(page)
  await page.getByRole('button', { name: /^Will it finish/ }).click()
  await expect(ask(page)).toContainText('The reply stopped before its end.')
})

test('deleting everything during a reply leaves no chat in any tab', async ({ page, context }) => {
  await context.addInitScript(halfReply)
  await start(page)
  await send(page, 'Erase me')
  await expect.poll(async () => (await records(page)).length).toBe(1)
  await eraseIn(context)
  await expect(ask(page)).not.toContainText('Half a reply')
  await expect(ask(page).getByText('Past chats')).toHaveCount(0)
  // A late save would have come by the next step of the database.
  await page.reload()
  expect(await records(page)).toEqual([])
})

test('two tabs that continue one chat keep both, and a deletion reaches the other tab', async ({ page, context }) => {
  let count = 0
  await context.route(chat, route => answer(`Reply ${++count}`)(route))
  await start(page)
  await send(page, 'Shared start')
  await expect(ask(page)).toContainText('Reply 1')
  await expect.poll(async () => (await records(page)).length).toBe(1)
  const other = await context.newPage()
  await open(other)
  await other.getByRole('button', { name: /^Shared start/ }).click()
  await send(other, 'From the other tab')
  await expect(ask(other)).toContainText('Reply 2')
  await expect.poll(async () => (await records(page))[0]?.turns.length).toBe(4)
  await send(page, 'From the first tab', false)
  await expect(ask(page)).toContainText('Reply 3')
  await expect.poll(async () => (await records(page)).length).toBe(2)
  expect(JSON.stringify(await records(page))).toMatch(/From the other tab.*From the first tab|From the first tab.*From the other tab/)

  await page.getByRole('button', { name: 'Past chats' }).click()
  await expect(ask(page).getByRole('button', { name: /^Shared start/ })).toHaveCount(2)
  await ask(page).locator('li', { hasNotText: 'Open now' }).getByRole('button', { name: /^Delete the chat/ }).click()
  await expect(ask(other)).not.toContainText('Reply 2')
})

test('a question that fails in one tab makes no second copy of a chat that went on in another', async ({ page, context }) => {
  let count = 0
  let works = true
  await context.route(chat, route => works ? answer(`Reply ${++count}`)(route) : route.fulfill({ status: 500, headers, body: '{}' }))
  await start(page)
  await send(page, 'Shared start')
  await expect(ask(page)).toContainText('Reply 1')
  await expect.poll(async () => (await records(page)).length).toBe(1)
  const other = await context.newPage()
  await open(other)
  await other.getByRole('button', { name: /^Shared start/ }).click()
  await send(other, 'From the other tab')
  await expect.poll(async () => (await records(page))[0]?.turns.length).toBe(4)
  works = false
  await send(page, 'This one fails', false)
  await expect(ask(page).getByRole('alert')).toBeVisible()
  // The list is read again after every question, so a copy would be in it by now.
  await page.getByRole('button', { name: 'Past chats' }).click()
  await expect(ask(page).getByRole('button', { name: /^Shared start/ })).toHaveCount(1)
  expect(await records(page)).toHaveLength(1)
})

test('a link written without its last slash still works in a past chat', async ({ page, context }) => {
  await context.route(chat, answer('Made by [Fadl](https://fadl.info).'))
  await start(page)
  await send(page, 'Who made this?')
  await expect(ask(page).getByRole('link', { name: 'Fadl' })).toBeVisible()
  await expect.poll(async () => (await records(page)).length).toBe(1)
  await open(page)
  await page.getByRole('button', { name: /^Who made this/ }).click()
  await expect(ask(page).getByRole('link', { name: 'Fadl' })).toBeVisible()
})

test('a late notice that a key was removed leaves a newer key alone', async ({ page }) => {
  await start(page)
  const kept = await page.evaluate(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'boarding-score:key', newValue: null }))
    return localStorage.getItem('boarding-score:key')
  })
  expect(kept).toContain('sk-or')
})

test('taking a chat back fails openly when everything was deleted meanwhile', async ({ page, context }) => {
  await context.route(chat, answer('Short lived'))
  await start(page)
  await send(page, 'Gone for good')
  await expect.poll(async () => (await records(page)).length).toBe(1)
  await page.getByRole('button', { name: 'Past chats' }).click()
  await ask(page).getByRole('button', { name: /^Delete the chat/ }).click()
  await expect(ask(page).getByRole('button', { name: /^Undo/ })).toBeVisible()
  // Another tab's deletion that this one has not heard of yet.
  await page.evaluate(() => localStorage.setItem('boarding-score:deleted', 'another tab'))
  await ask(page).getByRole('button', { name: /^Undo/ }).click()
  await expect(ask(page)).toContainText('That did not work')
  expect(await records(page)).toHaveLength(0)
})

test('a deletion takes, and gives back, what another tab added meanwhile', async ({ page, context }) => {
  await context.route(chat, answer('Added elsewhere'))
  await start(page)
  await send(page, 'Grows elsewhere')
  await expect.poll(async () => (await records(page)).length).toBe(1)
  await page.getByRole('button', { name: 'New chat' }).click()
  const other = await context.newPage()
  await open(other)
  await other.getByRole('button', { name: /^Grows elsewhere/ }).click()
  await page.getByRole('button', { name: 'Past chats', exact: true }).click()
  await expect(ask(page).getByRole('button', { name: /^Delete the chat/ })).toBeVisible()
  await send(other, 'One more')
  await expect.poll(async () => (await records(page))[0]?.turns.length).toBe(4)
  await ask(page).getByRole('button', { name: /^Delete the chat/ }).click()
  await ask(page).getByRole('button', { name: /^Undo/ }).click()
  await expect.poll(async () => (await records(page))[0]?.turns.length).toBe(4)
})

test('a browser that blocks the database says that the chat was not saved', async ({ page, context }) => {
  await context.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('blocked', 'SecurityError')
    }
  })
  await context.route(chat, answer('Still works'))
  await start(page)
  await send(page, 'Not saved')
  await expect(ask(page)).toContainText('Still works')
  await expect(ask(page)).toContainText('This browser did not save this chat')
  await expect(page.getByRole('button', { name: 'Past chats' })).toHaveCount(0)
})

test('only the latest 100 chats stay', async ({ page, context }) => {
  await context.route(chat, answer('Newest'))
  await start(page)
  await expect(page.getByLabel('Your question')).toBeVisible()
  await page.evaluate(() => new Promise<void>((resolve) => {
    const opening = indexedDB.open('boarding-score', 1)
    opening.onsuccess = () => {
      const transaction = opening.result.transaction('chats', 'readwrite')
      for (let at = 1; at <= 100; at++) transaction.objectStore('chats').put({ id: `old-${at}`, at, page: { path: '/', title: 'Home' }, turns: [{ from: 'visitor', text: `Old ${at}` }], deleted: null })
      transaction.oncomplete = () => {
        opening.result.close()
        resolve()
      }
    }
  }))
  await send(page, 'Number 101')
  await expect(ask(page)).toContainText('Newest')
  await expect.poll(async () => (await records(page)).some(({ turns }) => turns[0]!.text === 'Number 101')).toBe(true)
  const ids = (await records(page)).map(({ id }) => id)
  expect(ids).toHaveLength(100)
  expect(ids).not.toContain('old-1')

  // The open chat was pushed out by newer ones in another tab, and the chat says so.
  await page.evaluate(() => new Promise<void>((resolve) => {
    const opening = indexedDB.open('boarding-score', 1)
    opening.onsuccess = () => {
      const transaction = opening.result.transaction('chats', 'readwrite')
      transaction.objectStore('chats').clear()
      transaction.oncomplete = () => {
        opening.result.close()
        resolve()
      }
    }
  }))
  await send(page, 'Pushed out', false)
  await expect(ask(page)).toContainText('This browser did not save this chat')
})
