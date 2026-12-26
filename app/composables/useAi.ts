import { askAi, exchangeCode, keyProblem, providerIds, providers, randomText, signInUrl } from '~~/lib/ai'
import type { ProviderId, Tool } from '~~/lib/ai'
import { readChats, removeChat, writeChat } from '~~/lib/chats'
import type { SavedChat } from '~~/lib/chats'
import { createConversation, emptyChat } from '~~/lib/conversation'
import type { Material } from '~~/lib/conversation'

type Connection = { provider: ProviderId, key: string, model: string, remember: boolean }
/** What the visitor has written and not sent, with the text of the page it is about. */
type Draft = { text: string, quote: string }
type SignIn = { verifier: string, state: string, locale: 'en' | 'ar', remember: boolean, at: number, draft: Draft }

const prefix = 'boarding-score:'
const keyItem = `${prefix}key`
const signInItem = `${prefix}sign-in`
/** The last model chosen, so connecting again does not go back to a paid one. */
const modelItem = `${prefix}model`
/** When everything was last deleted. Other tabs compare it, so none of them brings a key back. */
export const deletedItem = `${prefix}deleted`
const signInLife = 10 * 60_000

// Module state on purpose: useState would write a key into the page's own data. Nothing here changes during the build.
const connection = shallowRef<Connection | null>(null)
/** The open chat. Each question takes the page that is open at that moment. */
const chat = ref(emptyChat())
const draft = reactive<Draft>({ text: '', quote: '' })
/** Free models have their own conditions, so agreeing to a paid one does not cover them. */
const agreed = reactive(new Set<string>())
const signIn = ref<'done' | 'refused' | 'failed' | null>(null)
/** Saved chats, newest first. Read when the chat window opens. */
const past = shallowRef<SavedChat[]>([])
let tabs: BroadcastChannel | null = null
/** The sign-in in progress. The running reply has its own in the conversation. */
let signingIn = new AbortController()
let seenDeletion: string | null = null
/** What OpenRouter sent back in the address. */
let returned: { code: string | null, state: string | null } | null = null

const lastDeletion = (): string | null => localStorage.getItem(deletedItem)
const conversation = createConversation({ chat, past, store: { readChats, writeChat, removeChat }, lastDeletion, knownDeletion: () => seenDeletion, tell: id => tabs?.postMessage(id) })

function parse(raw: string | null): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(raw ?? 'null')
    return typeof value === 'object' ? value as Record<string, unknown> | null : null
  } catch {
    return null
  }
}

/** Cancels what is running first, so a late answer cannot restore anything. */
function cancel(): void {
  signingIn.abort()
  signingIn = new AbortController()
  conversation.stop()
}

function forget(): void {
  cancel()
  connection.value = null
  signIn.value = null
  agreed.clear()
  conversation.clear()
  Object.assign(draft, { text: '', quote: '' })
  sessionStorage.removeItem(signInItem)
  seenDeletion = localStorage.getItem(deletedItem)
}

export function useAi() {
  const config = useRuntimeConfig()
  const enabled = providerIds.filter(id => config.public.aiProviders.split(',').includes(id))

  function connect(provider: ProviderId, key: string, remember: boolean, choice?: string): void {
    if (choice) localStorage.setItem(modelItem, choice)
    const { models } = providers[provider]
    const model = (models.find(item => item.id === (choice ?? localStorage.getItem(modelItem))) ?? models[0]).id
    connection.value = { provider, key, model, remember }
    if (remember) localStorage.setItem(keyItem, JSON.stringify({ provider, key, model, deleted: localStorage.getItem(deletedItem) }))
    else localStorage.removeItem(keyItem)
  }

  /** Only in this tab. Another one may have saved a newer key. */
  function letGo(): void {
    cancel()
    connection.value = null
    signIn.value = null
  }

  function disconnect(): void {
    letGo()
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

  /** False when saved chats could not be deleted. */
  async function deleteEverything(): Promise<boolean> {
    forget()
    for (const item of Object.keys(localStorage)) if (item.startsWith(prefix)) localStorage.removeItem(item)
    seenDeletion = String(Date.now())
    localStorage.setItem(deletedItem, seenDeletion)
    return conversation.removeOld()
  }

  async function startSignIn(locale: SignIn['locale'], remember: boolean): Promise<void> {
    const { signal } = signingIn
    const [verifier, state] = [randomText(), randomText()]
    const url = await signInUrl(`${location.origin}/openrouter`, verifier, state)
    if (signal.aborted) return
    sessionStorage.setItem(signInItem, JSON.stringify({ verifier, state, locale, remember, at: Date.now(), draft: { ...draft } } satisfies SignIn))
    location.assign(url)
  }

  /** Returns the language the visitor started in. */
  async function finishSignIn(): Promise<SignIn['locale']> {
    const { code, state } = returned ?? { code: null, state: null }
    returned = null
    const pending = parse(sessionStorage.getItem(signInItem)) as SignIn | null
    sessionStorage.removeItem(signInItem)
    const locale = pending?.locale === 'ar' ? 'ar' : 'en'
    const { signal } = signingIn
    const deletion = localStorage.getItem(deletedItem)
    // Leaving for the sign-in emptied the page. The question comes back even if the visitor changed their mind there.
    if (pending && Number(deletion ?? 0) < pending.at) Object.assign(draft, pending.draft)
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

  /** True once a reply is in. False at once without a connection. */
  async function ask(material: Promise<Material>, reader: (found: (title: string, links: string[]) => void) => Tool, question: string, quote: string): Promise<boolean> {
    const current = connection.value
    if (!current) return false
    return conversation.ask((prompt, signal, live) => askAi(current.provider, current.key, current.model, prompt, signal, live), material, reader, question, quote)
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
    if ('BroadcastChannel' in window) {
      tabs = new BroadcastChannel(`${prefix}chats`)
      tabs.onmessage = ({ data }) => conversation.removedElsewhere(data)
    }
    window.addEventListener('storage', ({ key, newValue }) => {
      // A null key means that all storage was cleared.
      if (key === deletedItem || key === null) forget()
      else if (key === keyItem && newValue === null && connection.value?.remember) letGo()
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

  const { stop, newChat, refreshPast, openPast, removePast, undoRemove } = conversation
  return { enabled, connection: readonly(connection), chat, draft, agreed, signIn: readonly(signIn), connect, disconnect, deleteEverything, startSignIn, takeCode, finishSignIn, ask, stop, newChat, past, refreshPast, openPast, removePast, undoRemove, watchTabs }
}
