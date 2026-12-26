import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { askAi } from '../lib/ai'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const word = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content }, finish_reason: null }] })}\n\n`
const thought = 'data: {"choices":[{"delta":{"content":"","reasoning":"Let me see"},"finish_reason":null}]}\n\n'
const alive = ': OPENROUTER PROCESSING\n\n'

/** Status 200 at once, then each text after its wait in seconds. */
function company(...parts: [number, string][]): void {
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => new Response(new ReadableStream({
    async start(controller) {
      init.signal!.addEventListener('abort', () => controller.error(init.signal!.reason))
      for (const [seconds, text] of parts) {
        await new Promise(resolve => setTimeout(resolve, seconds * 1000))
        if (init.signal!.aborted) return
        controller.enqueue(new TextEncoder().encode(text))
      }
      controller.close()
    }
  }), { headers: { 'Content-Type': 'text/event-stream' } }))
}
const texts: string[] = []
const thoughts: string[] = []
async function ask(minutes: number, model = 'anthropic/claude-sonnet-5.6') {
  texts.length = thoughts.length = 0
  const reply = askAi('openrouter', `sk-or-${'k'.repeat(30)}`, model, { instructions: '', data: '', turns: [{ from: 'visitor', text: 'Why?' }] }, new AbortController().signal, { text: text => texts.push(text), thoughts: text => thoughts.push(text) })
    .catch((error: unknown) => error)
  await vi.advanceTimersByTimeAsync(minutes * 60_000)
  return reply
}

it('waits for a model that thinks for minutes, and shows each word as it comes', async () => {
  company([100, alive], [100, alive], [100, thought], [100, word('More ')], [100, word('points.')], [1, 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'])
  expect(await ask(9)).toEqual({ from: 'ai', text: 'More points.', cut: false })
  expect(texts).toEqual(['More ', 'More points.'])
  expect(thoughts.at(-1)).toBe('Let me see')
})

it('gives up on a company that goes silent', async () => {
  company([30, alive], [130, alive])
  expect(await ask(3)).toMatchObject({ code: 'slow' })
})

it('keeps the words of a reply that breaks off', async () => {
  company([1, word('More poi')], [1, 'data: {"error":{"code":502},"choices":[{"delta":{"content":""},"finish_reason":"error"}]}\n\n'])
  expect(await ask(1)).toEqual({ from: 'ai', text: 'More poi', cut: true })
})

it('leaves a free model that only thinks after 20 seconds, and says so in the end', async () => {
  const thinking = Array.from({ length: 200 }, (): [number, string] => [1, thought])
  company(...thinking)
  // 20 seconds, 20 seconds, then a minute for the last one.
  expect(await ask(1.7, 'openrouter/free')).toMatchObject({ code: 'slow' })
})

it('lets a free model finish once its answer has started', async () => {
  company([15, word('More ')], [30, word('points.')], [1, 'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'])
  expect(await ask(1, 'openrouter/free')).toEqual({ from: 'ai', text: 'More points.', cut: false })
})
