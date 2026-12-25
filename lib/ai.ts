// Calls an AI company straight from the visitor's browser with the visitor's own key. Nothing passes through us.

export type ProviderId = 'openrouter' | 'openai' | 'anthropic' | 'gemini'
export type Turn = { from: 'visitor' | 'ai', text: string, /** The reply stopped before its end, at the length limit or a content filter. */ cut?: boolean, /** The only addresses the reply may link to: the sources of the page it was asked on. */ links?: string[] }
export type Prompt = { instructions: string, data: string, turns: Turn[] }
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
  body: (model: string, prompt: Prompt) => object
  /** One event of the stream. `end` says how the reply finished. */
  read: (event: unknown) => Step
}
type Step = { text?: string, end?: 'whole' | 'cut', problem?: AiProblem }

const maxTokens = 8000
const maxTurns = 10
/** Counted from the last thing that arrived, not from the start: a free model can think for minutes before its first word. */
const patience = 120_000
export const maxQuestion = 2000
export const freeModel = 'openrouter/free'

const messages = ({ data, turns }: Prompt): { role: 'user' | 'assistant', content: string }[] => {
  const recent = turns.slice(-maxTurns)
  // A conversation has to open with the visitor.
  while (recent[0]?.from === 'ai') recent.shift()
  return [{ role: 'user', content: data }, ...recent.map(({ from, text }) => ({ role: from === 'ai' ? 'assistant' as const : 'user' as const, content: text }))]
}
const problems: Record<number, AiProblem> = { 401: 'key', 402: 'credit', 403: 'key', 429: 'limit' }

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
    body: (model, prompt) => ({
      model,
      // OpenRouter checks the credit for the longest reply this allows, before the model starts. Free models are not checked.
      max_tokens: model === freeModel ? maxTokens : maxTokens / 2,
      stream: true,
      // Many free models think at their highest level unless told otherwise. A model without this level gets its nearest one.
      reasoning: { effort: 'low' },
      messages: [{ role: 'system', content: prompt.instructions }, ...messages(prompt)],
      // Free hosts usually keep what they receive, so asking them not to would leave none.
      ...(model === freeModel ? {} : { provider: { data_collection: 'deny' } })
    }),
    read: (event) => {
      const { choices, error } = event as { choices?: { delta?: { content?: string }, finish_reason?: string | null }[], error?: { code?: number } }
      if (error) return { problem: problems[error.code ?? 0] ?? 'failed' }
      const { delta, finish_reason: reason } = choices?.[0] ?? {}
      return { text: delta?.content, end: ended(reason, 'stop') }
    }
  },
  openai: {
    name: 'OpenAI',
    keys: 'https://platform.openai.com/api-keys',
    models: [{ id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' }, { id: 'gpt-6-luna', name: 'GPT-6 Luna' }],
    url: () => 'https://api.openai.com/v1/responses',
    headers: key => ({ Authorization: `Bearer ${key}` }),
    body: (model, prompt) => ({ model, max_output_tokens: maxTokens, store: false, stream: true, instructions: prompt.instructions, input: messages(prompt) }),
    read: (event) => {
      const { type, delta, item, code, response } = event as { type?: string, delta?: string, item?: { type?: string }, code?: string, response?: { error?: { code?: string } } }
      switch (type) {
        // A reply can hold more than one message.
        case 'response.output_item.added': return { text: item?.type === 'message' ? '\n\n' : '' }
        case 'response.output_text.delta': return { text: delta }
        case 'response.completed': return { end: 'whole' }
        case 'response.incomplete': return { end: 'cut' }
        case 'response.failed':
        case 'error': return { problem: (code ?? response?.error?.code) === 'rate_limit_exceeded' ? 'limit' : 'failed' }
        default: return {}
      }
    }
  },
  anthropic: {
    name: 'Anthropic',
    keys: 'https://platform.claude.com/settings/keys',
    models: [{ id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6' }, { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' }],
    url: () => 'https://api.anthropic.com/v1/messages',
    headers: key => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }),
    body: (model, prompt) => ({ model, max_tokens: maxTokens, stream: true, system: prompt.instructions, messages: messages(prompt) }),
    read: (event) => {
      const { type, delta, error } = event as { type?: string, delta?: { type?: string, text?: string, stop_reason?: string }, error?: { type?: string } }
      if (type === 'error') return { problem: error?.type === 'rate_limit_error' ? 'limit' : 'failed' }
      if (type === 'content_block_delta') return { text: delta?.type === 'text_delta' ? delta.text : '' }
      return type === 'message_delta' ? { end: ended(delta?.stop_reason, 'end_turn') } : {}
    }
  },
  gemini: {
    name: 'Google Gemini',
    keys: 'https://aistudio.google.com/api-keys',
    // Free keys work with the first one only.
    models: [{ id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }, { id: 'gemini-4-neon', name: 'Gemini 4 Neon' }],
    url: model => `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
    headers: key => ({ 'x-goog-api-key': key }),
    body: (_model, prompt) => ({
      systemInstruction: { parts: [{ text: prompt.instructions }] },
      contents: messages(prompt).map(({ role, content }) => ({ role: role === 'assistant' ? 'model' : 'user', parts: [{ text: content }] })),
      generationConfig: { maxOutputTokens: maxTokens }
    }),
    read: (event) => {
      const { candidates, error } = event as { candidates?: { content?: { parts?: { text?: string, thought?: boolean }[] }, finishReason?: string }[], error?: { code?: number } }
      if (error) return { problem: problems[error.code ?? 0] ?? 'failed' }
      const { content, finishReason } = candidates?.[0] ?? {}
      return { text: (content?.parts ?? []).filter(part => !part.thought).map(part => part.text ?? '').join(''), end: ended(finishReason, 'STOP') }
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

/** `onText` gets the whole text so far. A reply that breaks off keeps what arrived, marked as cut. */
export async function askAi(id: ProviderId, key: string, model: string, prompt: Prompt, signal: AbortSignal, onText: (text: string) => void = () => {}): Promise<Turn> {
  const { url, headers, body, read } = providers[id]
  let text = ''
  let end: Step['end']
  try {
    await post(url(model), headers(key), body(model, prompt), signal, async (response, working) => {
      if (!response.headers.get('Content-Type')?.includes('text/event-stream') || !response.body) throw new AiFailed('failed')
      for await (const event of events(response.body, working)) {
        const step = read(event)
        if (step.problem) throw new AiFailed(step.problem)
        end = step.end ?? end
        if (!step.text) continue
        text = (text + step.text).trimStart()
        onText(text)
      }
    })
  } catch (error) {
    if (signal.aborted || !text.trim()) throw error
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
