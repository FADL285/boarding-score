// Calls an AI company straight from the visitor's browser with the visitor's own key. Nothing passes through us.

export type ProviderId = 'openrouter' | 'openai' | 'anthropic' | 'gemini'
export type Turn = { from: 'visitor' | 'ai', text: string, /** The reply stopped before its end, at the length limit or a content filter. */ cut?: boolean }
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
  read: (reply: unknown) => { text?: string, cut: boolean }
}

const maxTokens = 8000
const maxTurns = 10
const timeout = 120_000
export const maxQuestion = 2000
export const freeModel = 'openrouter/free'

const messages = ({ data, turns }: Prompt): { role: 'user' | 'assistant', content: string }[] => {
  const recent = turns.slice(-maxTurns)
  // A conversation has to open with the visitor.
  while (recent[0]?.from === 'ai') recent.shift()
  return [{ role: 'user', content: data }, ...recent.map(({ from, text }) => ({ role: from === 'ai' ? 'assistant' as const : 'user' as const, content: text }))]
}
type Part = { type?: string, text?: string }
const joined = (parts: Part[] | undefined, type: string): string => (parts ?? []).filter(part => part.type === type).map(part => part.text ?? '').join('')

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
      max_tokens: maxTokens,
      messages: [{ role: 'system', content: prompt.instructions }, ...messages(prompt)],
      // Free hosts usually keep what they receive, so asking them not to would leave none.
      ...(model === freeModel ? {} : { provider: { data_collection: 'deny' } })
    }),
    read: (reply) => {
      const choice = (reply as { choices?: { message?: { content?: string }, finish_reason?: string }[] }).choices?.[0]
      return { text: choice?.message?.content, cut: ['length', 'content_filter'].includes(choice?.finish_reason ?? '') }
    }
  },
  openai: {
    name: 'OpenAI',
    keys: 'https://platform.openai.com/api-keys',
    models: [{ id: 'gpt-6.2-sol', name: 'GPT-6.2 Sol' }, { id: 'gpt-6-luna', name: 'GPT-6 Luna' }],
    url: () => 'https://api.openai.com/v1/responses',
    headers: key => ({ Authorization: `Bearer ${key}` }),
    body: (model, prompt) => ({ model, max_output_tokens: maxTokens, store: false, instructions: prompt.instructions, input: messages(prompt) }),
    read: (reply) => {
      const { output, status } = reply as { output?: { type?: string, content?: Part[] }[], status?: string }
      return { text: (output ?? []).filter(item => item.type === 'message').map(item => joined(item.content, 'output_text')).join('\n\n'), cut: status === 'incomplete' }
    }
  },
  anthropic: {
    name: 'Anthropic',
    keys: 'https://platform.claude.com/settings/keys',
    models: [{ id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6' }, { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5' }],
    url: () => 'https://api.anthropic.com/v1/messages',
    headers: key => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' }),
    body: (model, prompt) => ({ model, max_tokens: maxTokens, system: prompt.instructions, messages: messages(prompt) }),
    read: (reply) => {
      const { content, stop_reason: reason } = reply as { content?: Part[], stop_reason?: string }
      return { text: joined(content, 'text'), cut: reason === 'max_tokens' || reason === 'refusal' }
    }
  },
  gemini: {
    name: 'Google Gemini',
    keys: 'https://aistudio.google.com/api-keys',
    // Free keys work with the first one only.
    models: [{ id: 'gemini-3.8-flash', name: 'Gemini 3.8 Flash' }, { id: 'gemini-4-neon', name: 'Gemini 4 Neon' }],
    url: model => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    headers: key => ({ 'x-goog-api-key': key }),
    body: (_model, prompt) => ({
      systemInstruction: { parts: [{ text: prompt.instructions }] },
      contents: messages(prompt).map(({ role, content }) => ({ role: role === 'assistant' ? 'model' : 'user', parts: [{ text: content }] })),
      generationConfig: { maxOutputTokens: maxTokens }
    }),
    read: (reply) => {
      const { content, finishReason } = (reply as { candidates?: { content?: { parts?: { text?: string, thought?: boolean }[] }, finishReason?: string }[] }).candidates?.[0] ?? {}
      return { text: (content?.parts ?? []).filter(part => !part.thought).map(part => part.text ?? '').join(''), cut: finishReason !== 'STOP' }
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

const problems: Record<number, AiProblem> = { 401: 'key', 402: 'credit', 403: 'key', 429: 'limit' }

async function post(url: string, headers: Record<string, string>, body: object, signal: AbortSignal): Promise<unknown> {
  const deadline = AbortSignal.timeout(timeout)
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, deadline]),
      redirect: 'error', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer'
    })
    if (!response.ok) {
      // Google reports a wrong key as a bad request.
      const wrongKey = response.status === 400 && (await response.text()).includes('API_KEY_INVALID')
      throw new AiFailed(wrongKey ? 'key' : problems[response.status] ?? 'failed')
    }
    return await response.json()
  } catch (error) {
    signal.throwIfAborted()
    if (error instanceof AiFailed) throw error
    if (error instanceof SyntaxError) throw new AiFailed('failed')
    throw new AiFailed(deadline.aborted ? 'slow' : 'network')
  }
}

export async function askAi(id: ProviderId, key: string, model: string, prompt: Prompt, signal: AbortSignal): Promise<Turn> {
  const { url, headers, body, read } = providers[id]
  const { text, cut } = read(await post(url(model), headers(key), body(model, prompt), signal) ?? {})
  if (typeof text !== 'string' || !text.trim()) throw new AiFailed('empty')
  return { from: 'ai', text: text.trim(), cut }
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
  const reply = await post('https://openrouter.ai/api/v1/auth/keys', {}, { code, code_verifier: verifier, code_challenge_method: 'S256' }, signal) as { key?: unknown } | null
  if (typeof reply?.key !== 'string' || keyProblem('openrouter', reply.key)) throw new AiFailed('failed')
  return reply.key
}
