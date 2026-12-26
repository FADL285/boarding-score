import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiFailed, askAi, exchangeCode, freeModel, keyProblem, providerIds, providers, signInUrl } from '../lib/ai'
import type { ProviderId, Turn } from '../lib/ai'
import { readPageTool, requestedPage } from '../lib/site-pages'

const key = `sk-or-${'k'.repeat(30)}`
const question: Turn = { from: 'visitor', text: 'Why?' }
const prompt = { instructions: 'RULES', data: 'DATA', turns: [question] }
const quiet = () => new AbortController().signal

function reply(body: unknown, status = 200) {
  const fake = vi.fn(async (_url: string, _init: RequestInit) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', fake)
  return fake
}
afterEach(() => vi.unstubAllGlobals())

/** A company's stream: one event for each item, cut into odd pieces as a network would. */
function stream(...events: unknown[]) {
  const bytes = new TextEncoder().encode(`: hello\n\n${events.map(event => `event: x\r\ndata: ${JSON.stringify(event)}\r\n\r\n`).join('')}`)
  const fake = vi.fn(async (_url: string, _init: RequestInit) => new Response(new ReadableStream({
    start(controller) {
      for (let at = 0; at < bytes.length; at += 7) controller.enqueue(bytes.slice(at, at + 7))
      controller.close()
    }
  }), { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } }))
  vi.stubGlobal('fetch', fake)
  return fake
}

const good: Record<ProviderId, unknown[]> = {
  openrouter: [{ choices: [{ delta: { reasoning: 'secret' } }] }, { choices: [{ delta: { content: ' مرحبًا ' } }] }, { choices: [{ delta: { content: 'بك' }, finish_reason: 'stop' }] }, { choices: [], usage: {} }],
  openai: [{ type: 'response.created' }, { type: 'response.reasoning_summary_text.delta', delta: 'secret' }, { type: 'response.output_item.added', item: { type: 'message' } }, { type: 'response.output_text.delta', delta: 'مرحبًا ' }, { type: 'response.output_text.delta', delta: 'بك' }, { type: 'response.completed' }],
  anthropic: [{ type: 'ping' }, { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'secret' } }, { type: 'content_block_delta', delta: { type: 'text_delta', text: 'مرحبًا ' } }, { type: 'content_block_delta', delta: { type: 'text_delta', text: 'بك' } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }, { type: 'message_stop' }],
  gemini: [{ candidates: [{ content: { parts: [{ text: 'secret', thought: true }] } }] }, { candidates: [{ content: { parts: [{ text: 'مرحبًا ' }] } }] }, { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'بك' }] } }] }]
}
const hello = { from: 'ai', text: 'مرحبًا بك', cut: false }

describe('askAi', () => {
  it.each(providerIds.filter(id => id !== 'gemini'))('%s gets the key in a header only, and the parts separately', async (id) => {
    const fake = stream(...good[id])
    expect(await askAi(id, key, providers[id].models[0].id, prompt, quiet())).toEqual(hello)
    const [url, init] = fake.mock.calls[0]!
    expect(url).toBe(providers[id].url(''))
    expect(url).toMatch(/^https:/)
    expect(JSON.stringify(init.headers)).toContain(key)
    expect(init.body).not.toContain(key)
    expect(init).toMatchObject({ redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer' })
    const body = JSON.parse(String(init.body)) as { messages?: unknown[], input?: unknown[], system?: string, instructions?: string }
    const messages = body.messages ?? body.input ?? []
    expect(messages.slice(-2)).toEqual([{ role: 'user', content: 'DATA' }, { role: 'user', content: 'Why?' }])
    expect(body.system ?? body.instructions ?? messages[0]).toEqual(id === 'openrouter' ? { role: 'system', content: 'RULES' } : 'RULES')
  })

  it.each([[401, 'key'], [402, 'credit'], [403, 'key'], [429, 'limit'], [500, 'failed']])('turns status %i into "%s" without the text that came back', async (status, code) => {
    reply({ error: { message: `Incorrect API key provided: ${key}` } }, status)
    const error = await askAi('openai', key, 'm', prompt, quiet()).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(AiFailed)
    expect(error).toMatchObject({ code })
    expect(String(error)).not.toContain(key)
  })

  it.each(['null', '{}', '{"choices":[]}', '{"choices":[{"delta":{"content":null}}]}'])('treats %s as no answer', async (event) => {
    stream(JSON.parse(event))
    await expect(askAi('openrouter', key, 'm', prompt, quiet())).rejects.toMatchObject({ code: 'empty' })
  })

  it('reports a page that is not a stream and a lost connection', async () => {
    reply('<html>')
    await expect(askAi('openrouter', key, 'm', prompt, quiet())).rejects.toMatchObject({ code: 'failed' })
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(askAi('openrouter', key, 'm', prompt, quiet())).rejects.toMatchObject({ code: 'network' })
  })

  it('writes to Google in its own format, with the key in a header only', async () => {
    const fake = stream(...good.gemini)
    const turns: Turn[] = [question, { from: 'ai', text: 'Because.' }, { from: 'visitor', text: 'And?' }]
    expect(await askAi('gemini', key, 'gemini-3.8-flash', { ...prompt, turns }, quiet())).toEqual(hello)
    const [url, init] = fake.mock.calls[0]!
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:streamGenerateContent?alt=sse')
    expect(init.headers).toMatchObject({ 'x-goog-api-key': key })
    expect(init.body).not.toContain(key)
    expect(JSON.parse(String(init.body))).toMatchObject({
      systemInstruction: { parts: [{ text: 'RULES' }] },
      contents: [['user', 'DATA'], ['user', 'Why?'], ['model', 'Because.'], ['user', 'And?']].map(([role, text]) => ({ role, parts: [{ text }] }))
    })
  })

  it('tells a wrong Google key from another bad request, and a blocked question from an answer', async () => {
    reply({ error: { code: 400, status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }, 400)
    await expect(askAi('gemini', key, 'm', prompt, quiet())).rejects.toMatchObject({ code: 'key' })
    reply({ error: { code: 400, status: 'FAILED_PRECONDITION' } }, 400)
    await expect(askAi('gemini', key, 'm', prompt, quiet())).rejects.toMatchObject({ code: 'failed' })
    stream({ promptFeedback: { blockReason: 'SAFETY' } })
    await expect(askAi('gemini', key, 'm', prompt, quiet())).rejects.toMatchObject({ code: 'empty' })
  })

  it.each<[ProviderId, unknown[]]>([
    ['openrouter', [{ choices: [{ delta: { content: 'Half' }, finish_reason: 'length' }] }]],
    ['openai', [{ type: 'response.output_text.delta', delta: 'Half' }, { type: 'response.incomplete' }]],
    ['anthropic', [{ type: 'content_block_delta', delta: { type: 'text_delta', text: 'Half' } }, { type: 'message_delta', delta: { stop_reason: 'max_tokens' } }]],
    ['gemini', [{ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'Half' }] } }] }]],
    ['openai', [{ type: 'response.output_text.delta', delta: 'Half' }]]
  ])('%s: marks a reply that stopped early', async (id, events) => {
    stream(...events)
    expect(await askAi(id, key, 'm', prompt, quiet())).toEqual({ from: 'ai', text: 'Half', cut: true })
  })

  it.each<[ProviderId, unknown, string]>([
    ['openrouter', { error: { code: 429, message: key }, choices: [{ delta: { content: '' }, finish_reason: 'error' }] }, 'limit'],
    ['openai', { type: 'response.failed', response: { error: { code: 'rate_limit_exceeded' } } }, 'limit'],
    ['openai', { type: 'error', code: 'server_error' }, 'failed'],
    ['anthropic', { type: 'error', error: { type: 'overloaded_error' } }, 'failed'],
    ['gemini', { error: { code: 429, status: 'RESOURCE_EXHAUSTED' } }, 'limit']
  ])('%s: reports an error that comes after status 200', async (id, event, code) => {
    stream(event)
    await expect(askAi(id, key, 'm', prompt, quiet())).rejects.toMatchObject({ code })
  })

  it('marks every line of the selected text and keeps it apart from the question', async () => {
    const fake = vi.fn(async () => new Response('', { status: 500 }))
    vi.stubGlobal('fetch', fake)
    await askAi('anthropic', key, 'm', { ...prompt, turns: [{ ...question, quote: 'One\nTwo' }] }, quiet()).catch(() => {})
    const { messages } = JSON.parse(String((fake.mock.calls[0] as unknown as [string, RequestInit])[1].body)) as { messages: { content: string }[] }
    expect(messages.at(-1)!.content).toBe('> One\n> Two\n\nWhy?')
  })
  it('sends recent turns only, starting with the visitor', async () => {
    const turns = Array.from({ length: 13 }, (_, index): Turn => ({ from: index % 2 ? 'ai' : 'visitor', text: String(index) }))
    const fake = stream(...good.anthropic)
    await askAi('anthropic', key, 'm', { ...prompt, turns }, quiet())
    const { messages } = JSON.parse(String(fake.mock.calls[0]![1].body)) as { messages: { content: string }[] }
    expect(messages.map(message => message.content)).toEqual(['DATA', '4', '5', '6', '7', '8', '9', '10', '11', '12'])
  })

  it('asks OpenRouter for hosts that do not keep data, except for free models', () => {
    expect(providers.openrouter.body('any', prompt, [])).toHaveProperty('provider.data_collection', 'deny')
    expect(providers.openrouter.body(freeModel, prompt, [])).not.toHaveProperty('provider')
  })
})

/** One stream for each request, in order. */
function streams(...replies: unknown[][]) {
  const bodies: Record<string, unknown>[] = []
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)))
    const events = replies[bodies.length - 1]!
    return new Response(events.map(event => `data: ${JSON.stringify(event)}\n\n`).join(''), { headers: { 'Content-Type': 'text/event-stream' } })
  })
  return bodies
}

describe('a model that opens a page', () => {
  const thinking = { type: 'thinking', thinking: 'Fees?', signature: 'signed' }
  const asks: Record<ProviderId, unknown[]> = {
    openrouter: [
      { choices: [{ delta: { content: 'One moment', reasoning: 'Fe', reasoning_details: [{ type: 'reasoning.text', index: 0, text: 'Fe' }] } }] },
      { choices: [{ delta: { reasoning: 'es?', reasoning_details: [{ type: 'reasoning.text', index: 0, text: 'es?', signature: 'signed' }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'read_page', arguments: '{"pa' } }] } }] },
      { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: 'ge":"fees"}' } }] }, finish_reason: 'tool_calls' }] }
    ],
    openai: [
      { type: 'response.output_item.done', item: { type: 'reasoning', id: 'r1', encrypted_content: 'signed' } },
      { type: 'response.output_item.done', item: { type: 'function_call', id: 'f1', call_id: 'c1', name: 'read_page', arguments: '{"page":"fees"}' } },
      { type: 'response.completed' }
    ],
    anthropic: [
      { type: 'content_block_start', index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'Fees?' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'signed' } },
      { type: 'content_block_stop', index: 0 },
      { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'c1', name: 'read_page', input: {} } },
      { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"page":' } },
      { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '"fees"}' } },
      { type: 'content_block_stop', index: 1 },
      { type: 'message_delta', delta: { stop_reason: 'tool_use' } }
    ],
    gemini: [
      { candidates: [{ content: { parts: [{ text: 'Fees?', thought: true }] } }] },
      { candidates: [{ finishReason: 'STOP', content: { parts: [{ thoughtSignature: 'signed', functionCall: { id: 'c1', name: 'read_page', args: { page: 'fees' } } }] } }] }
    ]
  }
  const sentBack: Record<ProviderId, unknown[]> = {
    openrouter: [
      { role: 'assistant', content: 'One moment', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read_page', arguments: '{"page":"fees"}' } }], reasoning_details: [{ type: 'reasoning.text', index: 0, text: 'Fees?', signature: 'signed' }] },
      { role: 'tool', tool_call_id: 'c1', content: 'PAGE' }
    ],
    openai: [
      { type: 'reasoning', id: 'r1', encrypted_content: 'signed' },
      { type: 'function_call', id: 'f1', call_id: 'c1', name: 'read_page', arguments: '{"page":"fees"}' },
      { type: 'function_call_output', call_id: 'c1', output: 'PAGE' }
    ],
    anthropic: [
      { role: 'assistant', content: [thinking, { type: 'tool_use', id: 'c1', name: 'read_page', input: { page: 'fees' } }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c1', content: 'PAGE' }] }
    ],
    gemini: [
      { role: 'model', parts: [{ text: 'Fees?', thought: true }, { thoughtSignature: 'signed', functionCall: { id: 'c1', name: 'read_page', args: { page: 'fees' } } }] },
      { role: 'user', parts: [{ functionResponse: { id: 'c1', name: 'read_page', response: { result: 'PAGE' } } }] }
    ]
  }
  const tool = () => ({ ...readPageTool, run: vi.fn(async (_input: unknown) => 'PAGE') })

  it.each(providerIds)('%s: gets the page, with its own message back unchanged', async (id) => {
    const bodies = streams(asks[id], good[id])
    const mine = tool()
    const thoughts: string[] = []
    expect(await askAi(id, key, 'm', { ...prompt, tool: mine }, quiet(), { thoughts: text => thoughts.push(text) })).toEqual(hello)
    expect(mine.run).toHaveBeenCalledExactlyOnceWith({ page: 'fees' })
    const [first, second] = bodies.map(body => (body.messages ?? body.input ?? body.contents) as unknown[])
    expect(second).toEqual([...first!, ...sentBack[id]])
    expect(bodies[1]!.tools).toEqual(bodies[0]!.tools)
    if (id !== 'openai') expect(thoughts).toContain('Fees?')
  })

  it('stops giving pages to a model that never answers', async () => {
    streams(...Array.from({ length: 5 }, () => asks.openrouter))
    const mine = tool()
    await expect(askAi('openrouter', key, 'm', { ...prompt, tool: mine }, quiet())).rejects.toMatchObject({ code: 'empty' })
    expect(mine.run).toHaveBeenCalledTimes(2)
  })

  it('opens only pages of this site', () => {
    expect(requestedPage({ page: '/guides/austria' })).toBe('guides/austria')
    for (const input of [null, 'fees', {}, { page: 'https://evil.example/fees' }, { page: '../connect' }, { page: { toString: null } }]) expect(requestedPage(input)).toBeNull()
  })
})

describe('free models', () => {
  it('asks the quick ones first, then OpenRouter\'s own choice', async () => {
    const bodies = streams([{ error: { code: 429 } }], [{ error: { code: 429 } }], good.openrouter)
    const switched = vi.fn()
    expect(await askAi('openrouter', key, freeModel, prompt, quiet(), { switched })).toEqual(hello)
    expect((bodies[0]!.models as string[]).every(model => model.endsWith(':free'))).toBe(true)
    // OpenRouter refuses more than three.
    expect((bodies[0]!.models as string[]).length).toBeLessThanOrEqual(3)
    expect(bodies[0]).not.toHaveProperty('model')
    expect(bodies[0]).toMatchObject({ reasoning: { enabled: false } })
    expect(bodies[1]).toMatchObject({ models: [expect.stringMatching(/:free$/)], reasoning: { enabled: false } })
    expect(bodies[2]).toMatchObject({ model: freeModel, reasoning: { effort: 'low' } })
    expect(switched).toHaveBeenCalledTimes(2)
  })

  it('does not ask twice when the key is wrong', async () => {
    const bodies = streams([{ error: { code: 401 } }])
    await expect(askAi('openrouter', key, freeModel, prompt, quiet())).rejects.toMatchObject({ code: 'key' })
    expect(bodies).toHaveLength(1)
  })
})

describe('keyProblem', () => {
  it('stops a key that is incomplete or belongs to another company', () => {
    expect(keyProblem('openrouter', key)).toBeNull()
    expect(keyProblem('openai', key)).toBe('other')
    expect(keyProblem('openrouter', `sk-ant-${'k'.repeat(30)}`)).toBe('other')
    expect(keyProblem('openai', `sk-${'k'.repeat(30)}`)).toBeNull()
    expect(keyProblem('gemini', `AIza${'k'.repeat(35)}`)).toBeNull()
    expect(keyProblem('openai', `AIza${'k'.repeat(35)}`)).toBe('other')
    expect(keyProblem('gemini', key)).toBe('other')
    expect(keyProblem('openai', 'sk-short')).toBe('shape')
    expect(keyProblem('openai', `sk-${'k'.repeat(30)}\nX: y`)).toBe('shape')
  })
})

describe('OpenRouter sign-in', () => {
  it('sends the challenge from the standard example, and never the verifier', async () => {
    const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
    const url = new URL(await signInUrl('https://example.com/openrouter', verifier, 'abc'))
    expect(url.origin).toBe('https://openrouter.ai')
    expect(url.searchParams.get('code_challenge')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
    expect(url.searchParams.get('state')).toBe('abc')
    expect(url.href).not.toContain(verifier)
  })

  it('accepts only a key that looks like one', async () => {
    reply({ key })
    expect(await exchangeCode('code', 'verifier', quiet())).toBe(key)
    reply({ key: '<b>' })
    await expect(exchangeCode('code', 'verifier', quiet())).rejects.toMatchObject({ code: 'failed' })
  })
})
