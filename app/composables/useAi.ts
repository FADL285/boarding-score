import { AiFailed, askAi, exchangeCode, keyProblem, providerIds, providers, randomText, signInUrl, unlessStopped } from '~~/lib/ai'
import type { AiProblem, ProviderId, Tool, Turn } from '~~/lib/ai'

type Connection = { provider: ProviderId, key: string, model: string, remember: boolean }
/** How a reply came about. Shown to the visitor, and never sent back to a model. */
export type Work = { thoughts: string, pages: string[], switched: boolean, seconds: number }
export type Material = { instructions: string, data: string, links: string[] }
/** `draft` is the part of the reply that has arrived. */
type Chat = { turns: (Turn & { work?: Work })[], draft: string, work: Work, busy: boolean, problem: AiProblem | null }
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
const noWork = (): Work => ({ thoughts: '', pages: [], switched: false, seconds: 0 })
const emptyChat = (): Chat => ({ turns: [], draft: '', work: noWork(), busy: false, problem: null })
/** One chat for the whole visit. Each question takes the page that is open at that moment. */
const chat = ref(emptyChat())
const draft = reactive<Draft>({ text: '', quote: '' })
/** Free models have their own conditions, so agreeing to a paid one does not cover them. */
const agreed = reactive(new Set<string>())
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
  chat.value = emptyChat()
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
    const { signal } = work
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

  /** True once a reply is in. A question that got no words back is taken back, so it can be sent again. */
  async function ask(material: Promise<Material>, reader: (found: (title: string, links: string[]) => void) => Tool, question: string, quote: string): Promise<boolean> {
    const current = connection.value
    // Kept, because a deletion puts a new chat in its place.
    const mine = chat.value
    if (!current || mine.busy) return false
    const { signal } = work
    mine.turns.push({ from: 'visitor', text: question, ...(quote && { quote }) })
    Object.assign(mine, { draft: '', work: noWork(), busy: true, problem: null })
    const links: string[] = []
    const started = Date.now()
    const done = (): Work => ({ ...mine.work, seconds: Math.round((Date.now() - started) / 1000) })
    try {
      const { links: own, ...prompt } = await unlessStopped(material, signal)
      links.push(...own)
      const tool = reader((title, more) => {
        // A page that arrives after Stop belongs to no reply.
        if (signal.aborted) return
        links.push(...more)
        if (!mine.work.pages.includes(title)) mine.work.pages.push(title)
      })
      const reply = await askAi(current.provider, current.key, current.model, { ...prompt, tool, turns: mine.turns }, signal, {
        text: (text) => {
          if (!signal.aborted) mine.draft = text
        },
        thoughts: (thoughts) => {
          if (!signal.aborted) mine.work.thoughts = thoughts
        },
        switched: () => mine.work.switched = true
      })
      signal.throwIfAborted()
      mine.turns.push({ ...reply, links, work: done() })
      return true
    } catch (error) {
      if (signal.aborted && mine.draft.trim()) {
        mine.turns.push({ from: 'ai', text: mine.draft.trim(), cut: true, links, work: done() })
        return true
      }
      mine.turns.pop()
      if (!signal.aborted) mine.problem = error instanceof AiFailed ? error.code : 'failed'
      return false
    } finally {
      Object.assign(mine, { draft: '', busy: false })
    }
  }

  function newChat(): void {
    stop()
    chat.value = emptyChat()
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

  return { enabled, connection: readonly(connection), chat, draft, agreed, signIn: readonly(signIn), connect, disconnect, deleteEverything, startSignIn, takeCode, finishSignIn, ask, stop, newChat, watchTabs }
}
