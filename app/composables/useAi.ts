import { AiFailed, askAi, exchangeCode, keyProblem, providerIds, providers, randomText, signInUrl } from '~~/lib/ai'
import type { AiProblem, ProviderId, Turn } from '~~/lib/ai'

type Connection = { provider: ProviderId, key: string, model: string, remember: boolean }
type Chat = { turns: Turn[], busy: boolean, problem: AiProblem | null }
type SignIn = { verifier: string, state: string, locale: 'en' | 'ar', remember: boolean, at: number }

const prefix = 'boarding-score:'
const keyItem = `${prefix}key`
const signInItem = `${prefix}sign-in`
/** When everything was last deleted. Other tabs compare it, so none of them brings a key back. */
export const deletedItem = `${prefix}deleted`
const signInLife = 10 * 60_000

// Module state on purpose: useState would write a key into the page's own data. Nothing here changes during the build.
const connection = shallowRef<Connection | null>(null)
const chats = reactive<Record<string, Chat>>({})
const agreed = reactive(new Set<ProviderId>())
const signIn = ref<'done' | 'refused' | 'failed' | null>(null)
let work = new AbortController()
let seenDeletion: string | null = null
/** What OpenRouter sent back in the address. */
let returned: { code: string | null, state: string | null } | null = null

function parse(raw: string | null): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    return typeof value === 'object' ? value as Record<string, unknown> | null : null
  } catch {
    return null
  }
}

/** Cancels what is running first, so a late answer cannot restore anything. */
function stop(): void {
  work.abort()
  work = new AbortController()
}

function forget(): void {
  stop()
  connection.value = null
  signIn.value = null
  agreed.clear()
  for (const id of Object.keys(chats)) Reflect.deleteProperty(chats, id)
  sessionStorage.removeItem(signInItem)
  seenDeletion = localStorage.getItem(deletedItem)
}

export function useAi() {
  const config = useRuntimeConfig()
  const enabled = providerIds.filter(id => config.public.aiProviders.split(',').includes(id))

  function connect(provider: ProviderId, key: string, remember: boolean, model = providers[provider].models[0].id): void {
    connection.value = { provider, key, model, remember }
    if (remember) localStorage.setItem(keyItem, JSON.stringify({ provider, key, model, deleted: localStorage.getItem(deletedItem) }))
    else localStorage.removeItem(keyItem)
  }

  function disconnect(): void {
    stop()
    connection.value = null
    signIn.value = null
    localStorage.removeItem(keyItem)
  }

  /** Reads a remembered key. Refuses one saved while another tab was deleting everything, and drops anything a newer version of the page no longer offers. */
  function restore(): void {
    seenDeletion = localStorage.getItem(deletedItem)
    const { provider, key, model, deleted } = parse(localStorage.getItem(keyItem)) ?? {}
    if (deleted !== seenDeletion) return localStorage.removeItem(keyItem)
    const id = enabled.find(item => item === provider)
    if (!id || typeof key !== 'string' || keyProblem(id, key)) return
    const known = providers[id].models.find(item => item.id === model)
    connection.value = { provider: id, key, model: (known ?? providers[id].models[0]).id, remember: true }
  }

  function deleteEverything(): void {
    forget()
    for (const item of Object.keys(localStorage)) if (item.startsWith(prefix)) localStorage.removeItem(item)
    seenDeletion = String(Date.now())
    localStorage.setItem(deletedItem, seenDeletion)
  }

  async function startSignIn(locale: SignIn['locale'], remember: boolean): Promise<void> {
    const { signal } = work
    const [verifier, state] = [randomText(), randomText()]
    const url = await signInUrl(`${location.origin}/openrouter`, verifier, state)
    if (signal.aborted) return
    sessionStorage.setItem(signInItem, JSON.stringify({ verifier, state, locale, remember, at: Date.now() } satisfies SignIn))
    location.assign(url)
  }

  /** Returns the language the visitor started in. */
  async function finishSignIn(): Promise<SignIn['locale']> {
    const { code, state } = returned ?? { code: null, state: null }
    returned = null
    const pending = parse(sessionStorage.getItem(signInItem)) as SignIn | null
    sessionStorage.removeItem(signInItem)
    const locale = pending?.locale === 'ar' ? 'ar' : 'en'
    const { signal } = work
    const deletion = localStorage.getItem(deletedItem)
    if (!enabled.includes('openrouter') || !pending || !code || pending.state !== state || Number(deletion ?? 0) >= pending.at || Date.now() - pending.at > signInLife) {
      signIn.value = 'refused'
      return locale
    }
    try {
      const key = await exchangeCode(code, pending.verifier, signal)
      signal.throwIfAborted()
      // The other tab's notice may still be on its way.
      if (localStorage.getItem(deletedItem) !== deletion) {
        forget()
        return locale
      }
      connect('openrouter', key, pending.remember)
      signIn.value = 'done'
    } catch {
      signIn.value = signal.aborted ? null : 'failed'
    }
    return locale
  }

  /** True once a reply is in. A failed question is taken back, so it can be sent again. */
  async function ask(id: string, prompt: { instructions: string, data: string }, question: string): Promise<boolean> {
    const current = connection.value
    if (!current || chats[id]?.busy) return false
    const { signal } = work
    chats[id] ??= { turns: [], busy: false, problem: null }
    const chat = chats[id]
    chat.turns.push({ from: 'visitor', text: question })
    Object.assign(chat, { busy: true, problem: null })
    try {
      const reply = await askAi(current.provider, current.key, current.model, { ...prompt, turns: chat.turns }, signal)
      signal.throwIfAborted()
      chat.turns.push(reply)
      return true
    } catch (error) {
      chat.turns.pop()
      if (!signal.aborted) chat.problem = error instanceof AiFailed ? error.code : 'failed'
      return false
    } finally {
      chat.busy = false
    }
  }

  /** Takes the code out of the address at once. */
  function takeCode(): void {
    const query = new URLSearchParams(location.search)
    returned = { code: query.get('code'), state: query.get('state') }
    history.replaceState(history.state, '', location.pathname)
  }

  /** Keeps this tab in step with deletions in others. Runs once, after the page is ready. */
  function watchTabs(): void {
    if (location.pathname !== '/openrouter') sessionStorage.removeItem(signInItem)
    restore()
    window.addEventListener('storage', ({ key, newValue }) => {
      // A null key means that all storage was cleared.
      if (key === deletedItem || key === null) forget()
      else if (key === keyItem && newValue === null && connection.value?.remember) disconnect()
    })
    window.addEventListener('pageshow', ({ persisted }) => {
      if (!persisted) return
      sessionStorage.removeItem(signInItem)
      const keyGone = connection.value?.remember && !localStorage.getItem(keyItem)
      if (localStorage.getItem(deletedItem) === seenDeletion && !keyGone) return
      document.documentElement.hidden = true
      forget()
      location.reload()
    })
  }

  return { enabled, connection: readonly(connection), chats, agreed, signIn: readonly(signIn), connect, disconnect, deleteEverything, startSignIn, takeCode, finishSignIn, ask, stop, watchTabs }
}
