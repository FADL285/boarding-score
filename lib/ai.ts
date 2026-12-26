// Calls an AI company straight from the visitor's browser with the visitor's own key. Nothing passes through us.

export type ProviderId = 'openrouter' | 'openai' | 'anthropic' | 'gemini'
export type Turn = { from: 'visitor' | 'ai', text: string, /** What the visitor selected on the page and asks about. */ quote?: string, /** The reply stopped before its end, at the length limit or a content filter. */ cut?: boolean, /** The only addresses the reply may link to: the sources of the pages it was given. */ links?: string[] }
export type Prompt = { instructions: string, data: string, turns: Turn[], tool?: Tool }
/** Something the model may ask the page to do. It runs in the visitor's browser. */
export type Tool = { name: string, description: string, parameters: object, run: (input: unknown) => Promise<string> }
/** Each gets the whole text so far. A model that asks for a page starts its text again. */
export type Live = { text?: (text: string) => void, thoughts?: (thoughts: string) => void, switched?: () => void }
export type AiProblem = 'key' | 'credit' | 'limit' | 'network' | 'slow' | 'empty' | 'failed'

/** Carries an id only. What a company writes back can repeat part of the key. */
export class AiFailed extends Error {
  constructor(readonly code: AiProblem) {
    super(`AI request failed: ${code}`)
  }
}

type Model = { id: string, name: string }
type Provider = {
  name: string
  /** Where the visitor makes a key and sets a spending limit. */
  keys: string
  models: [Model, ...Model[]]
  url: (model: string) => string
  headers: (key: string) => Record<string, string>
  /** `rounds` holds what the model asked for so far and what it got, in the company's own format. */
  body: (model: string, prompt: Prompt, rounds: object[]) => object
  /** One for each stream, because calls and signatures arrive in pieces. */
  reader: () => Reader
}
type Reader = {
  /** One event of the stream. `end` says how the reply finished. */
  read: (event: unknown) => Step
  calls: () => Call[]
  /** The model's own message, unchanged as the companies require, followed by the results. */
  round: (results: string[]) => object[]
}
type Step = { text?: string, thought?: string, end?: 'whole' | 'cut', problem?: AiProblem }
type Call = { id?: string, name: string, input: unknown }

const maxTokens = 8000
const maxTurns = 10
/** Counted from the last thing that arrived, not from the start: a free model can think for minutes before its first word. */
const patience = 120_000
export const maxQuestion = 2000
export const maxQuote = 1000
export const freeModel = 'openrouter/free'
/**
 * Free models that answer without thinking first, best Arabic first. OpenRouter takes three at most in one request, and moves on by itself from one that is busy.
 * The second request goes to another company, for when the first one is slow. OpenRouter's own random choice comes last, because many free models cannot stop thinking.
 */
const quickFree: Record<string, string[]> = {
  quick: ['google/gemma-4-31b-it:free', 'google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3.5-lightning:free'],
  spare: ['particle-ai/particle-1:free']
}
/** How long each choice gets for the first word of its answer. Thinking does not count: a model once thought until its space ran out, and the visitor waited 140 seconds. */
const freeSteps: [string, number][] = [['quick', 20_000], ['spare', 20_000], [freeModel, 60_000]]
/** Requests for one question. After the third the model is told to answer. */
const maxRounds = 5

/** The instructions say what these marks mean. */
const quoted = ({ quote, text }: Turn): string => quote ? `${quote.replace(/^/gm, '> ')}\n\n${text}` : text

const messages = ({ data, turns }: Prompt): { role: 'user' | 'assistant', content: string }[] => {
  const recent = turns.slice(-maxTurns)
  // A conversation has to open with the visitor.
  while (recent[0]?.from === 'ai') recent.shift()
  return [{ role: 'user', content: data }, ...recent.map(turn => ({ role: turn.from === 'ai' ? 'assistant' as const : 'user' as const, content: quoted(turn) }))]
}
const described = ({ name, description, parameters }: Tool): object => ({ name, description, parameters })
const problems: Record<number, AiProblem> = { 401: 'key', 402: 'credit', 403: 'key', 429: 'limit' }

/** A model can write a broken call. It then gets the tool's own complaint back. */
const parsed = (json: string): unknown => {
  try {
    return JSON.parse(json || '{}')
  } catch {
    return null
  }
}
const ended = (reason: string | null | undefined, whole: string): Step['end'] => reason ? reason === whole ? 'whole' : 'cut' : undefined

export const providers: Record<ProviderId, Provider> = {
  openrouter: {
    name: 'OpenRouter',
    keys: 'https://openrouter.ai/settings/keys',
    models: [
      { id: 'anthropic/claude-sonnet-5.6', name: 'Claude Sonnet 5.6' },
      { id: 'openai/gpt-6.2-sol', name: 'GPT-6.2 Sol' },
      { id: 'google/gemini-4-neon', name: 'Gemini 4 Neon' },
      { id: freeModel, name: 'Free models' }
    ],
    url: () => 'https://openrouter.ai/api/v1/chat/completions',
    headers: key => ({ Authorization: `Bearer ${key}` }),
    body: (model, prompt, rounds) => ({
      ...(quickFree[model]
        ? { models: quickFree[model], reasoning: { enabled: false } }
        // Many free models think at their highest level unless told otherwise. A model without this level gets its nearest one.
        : { model, reasoning: { effort: 'low' } }),
      // OpenRouter checks the credit for the longest reply this allows, before the model starts. Free models are not checked.
      max_tokens: model === freeModel || quickFree[model] ? maxTokens : maxTokens / 2,
      stream: true,
      messages: [{ role: 'system', content: prompt.instructions }, ...messages(prompt), ...rounds],
      ...(prompt.tool && { tools: [{ type: 'function', function: described(prompt.tool) }] }),
      // Free hosts usually keep what they receive, so asking them not to would leave none.
      ...(model === freeModel || quickFree[model] ? {} : { provider: { data_collection: 'deny' } })
    }),
    reader: () => {
      type Detail = { type?: string, index?: number, text?: string, summary?: string }
      type Part = { index?: number, id?: string, function?: { name?: string, arguments?: string } }
      let content = ''
      const details: Detail[] = []
      const calls: { id: string, type: 'function', function: { name: string, arguments: string } }[] = []
      return {
        read: (event) => {
          const { choices, error } = event as { choices?: { delta?: { content?: string, reasoning?: string, reasoning_details?: Detail[], tool_calls?: Part[] }, finish_reason?: string | null }[], error?: { code?: number } }
          if (error) return { problem: problems[error.code ?? 0] ?? 'failed' }
          const { delta, finish_reason: reason } = choices?.[0] ?? {}
          content += delta?.content ?? ''
          for (const detail of delta?.reasoning_details ?? []) {
            const last = details.at(-1)
            if (last && detail.type === 'reasoning.text' && last.type === detail.type && last.index === detail.index) Object.assign(last, detail, { text: (last.text ?? '') + (detail.text ?? '') })
            else details.push({ ...detail })
          }
          for (const { index = 0, id, function: part } of delta?.tool_calls ?? []) {
            const call = calls[index] ??= { id: '', type: 'function', function: { name: '', arguments: '' } }
            call.id ||= id ?? ''
            call.function.name ||= part?.name ?? ''
            call.function.arguments += part?.arguments ?? ''
          }
          const thought = delta?.reasoning ?? delta?.reasoning_details?.map(({ text, summary }) => text ?? summary ?? '').join('')
          return { text: delta?.content, thought, end: ended(reason, 'stop') }
        },
        calls: () => calls.filter(Boolean).map(call => ({ id: call.id, name: call.function.name, input: parsed(call.function.arguments) })),
        round: results => [
          { role: 'assistant', content: content || null, tool_calls: calls.filter(Boolean), ...(details.length && { reasoning_details: details }) },
          ...calls.filter(Boolean).map(({ id }, index) => ({ role: 'tool', tool_call_id: id, content: results[index] }))
        ]
      }
    }
  },
  openai: {
    name: 'OpenAI',
    keys: 'https://platform.openai.com/api-keys',
    models: [{ id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' }, { id: 'gpt-6-luna', name: 'GPT-6 Luna' }],
    url: () => 'https://api.openai.com/v1/responses',
    headers: key => ({ Authorization: `Bearer ${key}` }),
    body: (model, prompt, rounds) => ({
      model, max_output_tokens: maxTokens, store: false, stream: true, instructions: prompt.instructions, input: [...messages(prompt), ...rounds],
      ...(prompt.tool && { tools: [{ type: 'function', ...described(prompt.tool), strict: false }] })
    }),
    reader: () => {
      type Item = { type?: string, call_id?: string, name?: string, arguments?: string }
      const items: Item[] = []
      const calls = (): Item[] => items.filter(item => item.type === 'function_call')
      return {
        read: (event) => {
          const { type, delta, item, code, response } = event as { type?: string, delta?: string, item?: Item, code?: string, response?: { error?: { code?: string } } }
          switch (type) {
            // A reply can hold more than one message.
            case 'response.output_item.added': return { text: item?.type === 'message' ? '\n\n' : '' }
            case 'response.output_item.done':
              if (item) items.push(item)
              return {}
            case 'response.output_text.delta': return { text: delta }
            case 'response.completed': return { end: 'whole' }
            case 'response.incomplete': return { end: 'cut' }
            case 'response.failed':
            case 'error': return { problem: (code ?? response?.error?.code) === 'rate_limit_exceeded' ? 'limit' : 'failed' }
            default: return {}
          }
        },
        calls: () => calls().map(call => ({ id: call.call_id, name: call.name ?? '', input: parsed(call.arguments ?? '') })),
        round: results => [...items, ...calls().map((call, index) => ({ type: 'function_call_output', call_id: call.call_id, output: results[index] }))]
      }
    }
  },
  anthropic: {
    name: 'Anthropic',
    keys: 'https://platform.claude.com/settings/keys',
    models: [{ id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6' }, { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' }],
    url: () => 'https://api.anthropic.com/v1/messages',
    headers: key => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }),
    body: (model, prompt, rounds) => ({
      model, max_tokens: maxTokens, stream: true, system: prompt.instructions, messages: [...messages(prompt), ...rounds],
      thinking: { type: 'adaptive', display: 'summarized' },
      ...(prompt.tool && { tools: [{ name: prompt.tool.name, description: prompt.tool.description, input_schema: prompt.tool.parameters }] })
    }),
    reader: () => {
      type Block = { type?: string, id?: string, name?: string, text?: string, thinking?: string, signature?: string, input?: unknown }
      const blocks: Block[] = []
      const inputs: string[] = []
      const calls = (): Block[] => blocks.filter(block => block?.type === 'tool_use')
      return {
        read: (event) => {
          const { type, index = 0, content_block: start, delta, error } = event as {
            type?: string
            index?: number
            content_block?: Block
            error?: { type?: string }
            delta?: { type?: string, text?: string, thinking?: string, signature?: string, partial_json?: string, stop_reason?: string }
          }
          const block = blocks[index]
          if (type === 'error') return { problem: error?.type === 'rate_limit_error' ? 'limit' : 'failed' }
          if (type === 'content_block_start' && start) blocks[index] = { ...start }
          if (type === 'content_block_stop' && block?.type === 'tool_use') block.input = parsed(inputs[index] ?? '') ?? {}
          if (type === 'content_block_delta') {
            if (block && delta?.text) block.text = (block.text ?? '') + delta.text
            if (block && delta?.thinking) block.thinking = (block.thinking ?? '') + delta.thinking
            if (block && delta?.signature) block.signature = (block.signature ?? '') + delta.signature
            if (delta?.partial_json) inputs[index] = (inputs[index] ?? '') + delta.partial_json
            return { text: delta?.text, thought: delta?.thinking }
          }
          return type === 'message_delta' ? { end: ended(delta?.stop_reason, 'end_turn') } : {}
        },
        calls: () => calls().map(({ id, name = '', input }) => ({ id, name, input })),
        round: results => [
          { role: 'assistant', content: blocks.filter(Boolean) },
          { role: 'user', content: calls().map(({ id }, index) => ({ type: 'tool_result', tool_use_id: id, content: results[index] })) }
        ]
      }
    }
  },
  gemini: {
    name: 'Google Gemini',
    keys: 'https://aistudio.google.com/api-keys',
    // Free keys work with the first one only.
    models: [{ id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }, { id: 'gemini-4-neon', name: 'Gemini 4 Neon' }],
    url: model => `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    headers: key => ({ 'x-goog-api-key': key }),
    body: (_model, prompt, rounds) => ({
      systemInstruction: { parts: [{ text: prompt.instructions }] },
      contents: [...messages(prompt).map(({ role, content }) => ({ role: role === 'assistant' ? 'model' : 'user', parts: [{ text: content }] })), ...rounds],
      generationConfig: { maxOutputTokens: maxTokens, thinkingConfig: { includeThoughts: true } },
      ...(prompt.tool && { tools: [{ functionDeclarations: [described(prompt.tool)] }] })
    }),
    reader: () => {
      type Part = { text?: string, thought?: boolean, functionCall?: { id?: string, name?: string, args?: unknown } }
      const all: Part[] = []
      const calls = (): Part[] => all.filter(part => part.functionCall)
      const words = (parts: Part[], thought: boolean): string => parts.filter(part => Boolean(part.thought) === thought).map(part => part.text ?? '').join('')
      return {
        read: (event) => {
          const { candidates, error } = event as { candidates?: { content?: { parts?: Part[] }, finishReason?: string }[], error?: { code?: number } }
          if (error) return { problem: problems[error.code ?? 0] ?? 'failed' }
          const { content, finishReason } = candidates?.[0] ?? {}
          const parts = content?.parts ?? []
          all.push(...parts)
          return { text: words(parts, false), thought: words(parts, true), end: ended(finishReason, 'STOP') }
        },
        calls: () => calls().map(({ functionCall: call }) => ({ id: call!.id, name: call!.name ?? '', input: call!.args })),
        // Each part keeps its signature, which Google checks.
        round: results => [
          { role: 'model', parts: all },
          { role: 'user', parts: calls().map(({ functionCall: call }, index) => ({ functionResponse: { id: call!.id, name: call!.name, response: { result: results[index] } } })) }
        ]
      }
    }
  }
}
export const providerIds = Object.keys(providers) as ProviderId[]

/** Catches a key pasted under the wrong company before it is sent there. */
export function keyProblem(provider: ProviderId, key: string): 'shape' | 'other' | null {
  if (!/^[\x21-\x7e]{20,400}$/.test(key)) return 'shape'
  const owner = key.startsWith('sk-or-') ? 'openrouter' : key.startsWith('sk-ant-') ? 'anthropic' : key.startsWith('sk-') ? 'openai' : /^(AIza|AQ\.)/.test(key) ? 'gemini' : null
  return owner && owner !== provider ? 'other' : null
}

async function post<Reply>(url: string, headers: Record<string, string>, body: object, signal: AbortSignal, use: (response: Response, working: () => void) => Promise<Reply>): Promise<Reply> {
  const idle = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const working = (): void => {
    clearTimeout(timer)
    timer = setTimeout(() => idle.abort(), patience)
  }
  working()
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, idle.signal]),
      redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'
    })
    if (!response.ok) {
      // Google reports a wrong key as a bad request.
      const wrongKey = response.status === 400 && (await response.text()).includes('API_KEY_INVALID')
      throw new AiFailed(wrongKey ? 'key' : problems[response.status] ?? 'failed')
    }
    return await use(response, working)
  } catch (error) {
    signal.throwIfAborted()
    if (error instanceof AiFailed) throw error
    if (error instanceof SyntaxError) throw new AiFailed('failed')
    throw new AiFailed(idle.signal.aborted ? 'slow' : 'network')
  } finally {
    clearTimeout(timer)
  }
}

/** The JSON of each event. All four companies put it on one `data:` line. Comments between them say that the company is still working. */
async function* events(body: ReadableStream<Uint8Array>, working: () => void): AsyncGenerator<unknown> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let rest = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      working()
      const lines = (rest + decoder.decode(value, { stream: !done })).split(/\r?\n/)
      rest = done ? '' : lines.pop()!
      for (const line of lines) {
        const data = line.startsWith('data:') ? line.slice(5).trim() : ''
        if (data && data !== '[DONE]') yield JSON.parse(data) ?? {}
      }
      if (done) return
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

/** Stop has to work while something else is still loading. */
export function unlessStopped<Value>(work: Promise<Value>, signal: AbortSignal): Promise<Value> {
  return new Promise((resolve, reject) => {
    const stop = (): void => reject(signal.reason)
    if (signal.aborted) stop()
    signal.addEventListener('abort', stop, { once: true })
    void work.then(resolve, reject).finally(() => signal.removeEventListener('abort', stop))
  })
}

/** Free models: each choice in turn, until one starts to answer. */
export async function askAi(id: ProviderId, key: string, model: string, prompt: Prompt, signal: AbortSignal, live: Live = {}): Promise<Turn> {
  if (model !== freeModel) return converse(id, key, model, prompt, signal, live)
  let problem: unknown
  for (const [choice, limit] of freeSteps) {
    if (problem) {
      live.thoughts?.('')
      live.switched?.()
    }
    try {
      return await converse(id, key, choice, prompt, signal, live, limit)
    } catch (error) {
      if (signal.aborted || !(error instanceof AiFailed) || !['slow', 'limit', 'failed', 'empty'].includes(error.code)) throw error
      problem = error
    }
  }
  throw problem
}

/** A reply that breaks off keeps what arrived, marked as cut. `limit` is the longest wait for the first word, in each request. */
async function converse(id: ProviderId, key: string, model: string, prompt: Prompt, visitor: AbortSignal, live: Live, limit?: number): Promise<Turn> {
  const { url, headers, body, reader } = providers[id]
  const rounds: object[] = []
  let text = ''
  let thoughts = ''
  let end: Step['end']
  try {
    for (let round = 1; round <= maxRounds; round++) {
      const { read, calls, round: next } = reader()
      const late = new AbortController()
      const timer = limit && setTimeout(() => late.abort(new AiFailed('slow')), limit)
      const signal = AbortSignal.any([visitor, late.signal])
      await post(url(model), headers(key), body(model, prompt, rounds), signal, async (response, working) => {
        if (!response.headers.get('Content-Type')?.includes('text/event-stream') || !response.body) throw new AiFailed('failed')
        for await (const event of events(response.body, working)) {
          const step = read(event)
          if (step.problem) throw new AiFailed(step.problem)
          end = step.end ?? end
          if (step.text?.trim() || calls().length) clearTimeout(timer)
          if (step.thought) live.thoughts?.(thoughts += step.thought)
          if (!step.text) continue
          text = (text + step.text).trimStart()
          live.text?.(text)
        }
      }).finally(() => clearTimeout(timer))
      const asked = calls()
      if (!asked.length || !prompt.tool) break
      const { name, run } = prompt.tool
      const results = await unlessStopped(Promise.all(asked.map(call => round > 2 ? 'No more pages. Answer now with what you have.' : call.name === name ? run(call.input) : 'There is no such tool.')), visitor)
      rounds.push(...next(results))
      // Words before a request for a page only announce it.
      text = ''
      end = undefined
      live.text?.('')
      if (thoughts) thoughts += '\n\n'
    }
  } catch (error) {
    if (visitor.aborted || !text.trim()) throw error
    end = 'cut'
  }
  if (!text.trim()) throw new AiFailed('empty')
  return { from: 'ai', text: text.trim(), cut: end !== 'whole' }
}

const base64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
export const randomText = (): string => base64url(crypto.getRandomValues(new Uint8Array(32)))

/** OpenRouter's sign-in page. The limit and expiry are suggestions the visitor can change there. */
export async function signInUrl(callback: string, verifier: string, state: string): Promise<string> {
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  return `https://openrouter.ai/auth?${new URLSearchParams({
    callback_url: callback, code_challenge: challenge, code_challenge_method: 'S256', state, key_label: 'Boarding Score', limit: '5', expiration: '30-days'
  })}`
}

export async function exchangeCode(code: string, verifier: string, signal: AbortSignal): Promise<string> {
  const reply = await post('https://openrouter.ai/api/v1/auth/keys', {}, { code, code_verifier: verifier, code_challenge_method: 'S256' }, signal, response => response.json()) as { key?: unknown } | null
  if (typeof reply?.key !== 'string' || keyProblem('openrouter', reply.key)) throw new AiFailed('failed')
  return reply.key
}
