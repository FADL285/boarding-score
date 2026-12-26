// The chat: asking, stopping, saving, going back, deleting. It knows no key and no company.
import { AiFailed, randomText, unlessStopped } from './ai'
import type { AiProblem, Live, Prompt, Tool, Turn } from './ai'
import type { ChatPage, SavedChat, SavedTurn, readChats, removeChat, writeChat } from './chats'

/** How a reply came about. Shown to the visitor, and never sent back to a model. */
export type Work = { thoughts: string, pages: string[], switched: boolean, seconds: number }
export type Material = { instructions: string, data: string, links: string[], page: ChatPage }
/** The chat on the screen. */
export type Chat = {
  id: string
  turns: (Turn & { work?: Work })[]
  /** The part of the reply that has arrived. */
  draft: string
  work: Work
  /** What the reply may link to. */
  links: string[]
  busy: boolean
  problem: AiProblem | null
  page: ChatPage | null
  /** The last change to the saved copy that this tab knows of, or null without one. */
  seen: number | null
  /** For a chat brought back: how many turns it had, and when it last changed. */
  earlier: { turns: number, at: number } | null
  /** The browser refused to save it. */
  unsaved: boolean
}
/** Sends a question to the connected model. */
export type Send = (prompt: Prompt, signal: AbortSignal, live: Live) => Promise<Turn>
type Parts = {
  /** The open chat. Each question takes the page that is open at that moment. */
  chat: { value: Chat }
  /** Saved chats, newest first. */
  past: { value: SavedChat[] }
  store: { readChats: typeof readChats, writeChat: typeof writeChat, removeChat: typeof removeChat }
  /** The last "Delete everything" in any tab. */
  lastDeletion: () => string | null
  /** The last one this tab has acted on. */
  knownDeletion: () => string | null
  /** Tells the other tabs which chat was deleted. */
  tell: (id: string) => void
}

const noWork = (): Work => ({ thoughts: '', pages: [], switched: false, seconds: 0 })
export const emptyChat = (): Chat => ({ id: randomText(), turns: [], draft: '', work: noWork(), links: [], busy: false, problem: null, page: null, seen: null, earlier: null, unsaved: false })
/** How often a reply is saved while it arrives, for a page that closes before its end. */
const savePause = 2000

/** What is worth keeping now. A question counts once its reply has words. */
function wordsOf({ turns, draft, links: sources, busy }: Chat): SavedTurn[] {
  const all: Turn[] = !busy ? turns : draft.trim() ? [...turns, { from: 'ai', text: draft.trim(), cut: true, links: sources }] : turns.slice(0, -1)
  return all.map(({ from, text, quote, cut, links }) => ({ from, text, ...(quote && { quote }), ...(cut && { cut }), ...(links && { links: links.filter(link => text.includes(link.replace(/\/$/, ''))) }) }))
}

export function createConversation({ chat, past, store, lastDeletion, knownDeletion, tell }: Parts) {
  let saving: Promise<unknown> = Promise.resolve()
  let work = new AbortController()

  /** Cancels the running reply first, so late words cannot restore anything. */
  function stop(): void {
    work.abort()
    work = new AbortController()
  }

  /** One database step after another, so each sees what the last one did. */
  function queued<T>(step: () => Promise<T>): Promise<T> {
    const next = saving.then(step)
    saving = next.catch(() => {})
    return next
  }

  /** `deletion` is the one this tab knew of when the question was asked. After a newer one nothing is saved. */
  async function keep(mine: Chat, deletion: string | null): Promise<void> {
    try {
      await queued(async () => {
        const turns = wordsOf(mine)
        if (!turns.length) {
          if (mine.seen !== null) await store.removeChat(mine.id, mine.seen)
          mine.seen = null
          mine.unsaved = false
          return
        }
        // Always later than the last one, so another tab can tell the two apart.
        const at = Math.max(Date.now(), (mine.seen ?? 0) + 1)
        const id = await store.writeChat({ id: mine.id, at, page: { path: '/', title: '', ...mine.page }, turns, deleted: deletion }, mine.seen, lastDeletion)
        if (id) Object.assign(mine, { id, seen: at })
        mine.unsaved = !id
      })
    } catch {
      mine.unsaved = true
    }
  }

  async function refreshPast(): Promise<void> {
    try {
      past.value = await queued(() => store.readChats(lastDeletion))
    } catch {
      // Without storage there is nothing to go back to.
      past.value = []
    }
  }

  /** True once a reply is in. A question that got no words back is taken back, so it can be sent again. */
  async function ask(send: Send, material: Promise<Material>, reader: (found: (title: string, links: string[]) => void) => Tool, question: string, quote: string): Promise<boolean> {
    // Kept, because a deletion puts a new chat in its place.
    const mine = chat.value
    if (mine.busy) return false
    const { signal } = work
    const deletion = knownDeletion()
    let saved = 0
    let answered = false
    mine.turns.push({ from: 'visitor', text: question, ...(quote && { quote }) })
    const links: string[] = []
    Object.assign(mine, { draft: '', work: noWork(), links, busy: true, problem: null })
    const started = Date.now()
    const done = (): Work => ({ ...mine.work, seconds: Math.round((Date.now() - started) / 1000) })
    try {
      const { links: own, page, ...prompt } = await unlessStopped(material, signal)
      mine.page ??= page
      links.push(...own)
      const tool = reader((title, more) => {
        // A page that arrives after Stop belongs to no reply.
        if (signal.aborted) return
        links.push(...more)
        if (!mine.work.pages.includes(title)) mine.work.pages.push(title)
      })
      const reply = await send({ ...prompt, tool, turns: mine.turns }, signal, {
        text: (text) => {
          if (signal.aborted) return
          mine.draft = text
          if (!text.trim() || Date.now() - saved < savePause) return
          saved = Date.now()
          void keep(mine, deletion)
        },
        thoughts: (thoughts) => {
          if (!signal.aborted) mine.work.thoughts = thoughts
        },
        switched: () => mine.work.switched = true
      })
      signal.throwIfAborted()
      mine.turns.push({ ...reply, links, work: done() })
      return answered = true
    } catch (error) {
      if (signal.aborted && mine.draft.trim()) {
        mine.turns.push({ from: 'ai', text: mine.draft.trim(), cut: true, links, work: done() })
        return answered = true
      }
      mine.turns.pop()
      if (!mine.turns.length) mine.page = null
      if (!signal.aborted) mine.problem = error instanceof AiFailed ? error.code : 'failed'
      return false
    } finally {
      Object.assign(mine, { draft: '', busy: false })
      // A question that got nothing changed nothing, and another tab may have gone on with this chat.
      void (answered || saved ? keep(mine, deletion) : Promise.resolve()).then(refreshPast)
    }
  }

  function newChat(): void {
    stop()
    chat.value = emptyChat()
  }

  /** Brings a saved chat back. The next question continues it, with the page that is open then. */
  function openPast({ id, at, page, turns }: SavedChat): void {
    const { value: now } = chat
    // Another tab may have gone on with the chat that is open here.
    if (id === now.id && (now.busy || at === now.seen)) return
    stop()
    chat.value = { ...emptyChat(), id, page, turns: turns.map(turn => ({ ...turn })), seen: at, earlier: { turns: turns.length, at } }
  }

  /** Returns what can be taken back, or null when another tab deleted it first. Fails when the chat is still there. */
  async function removePast({ id }: SavedChat): Promise<SavedChat | null> {
    if (id === chat.value.id) newChat()
    try {
      const removed = await queued(() => store.removeChat(id))
      tell(id)
      return removed
    } finally {
      await refreshPast()
    }
  }

  /** False when it could not be written back. */
  async function undoRemove(saved: SavedChat): Promise<boolean> {
    const back = await queued(() => store.writeChat(saved, null, lastDeletion)).then(id => id !== null, () => false)
    await refreshPast()
    return back
  }

  /** Another tab deleted this chat. */
  function removedElsewhere(id: unknown): void {
    if (id === chat.value.id) newChat()
    if (past.value.length) void refreshPast()
  }

  /** Empties what is on the screen. The saved chats stay. */
  function clear(): void {
    newChat()
    past.value = []
  }

  /** Removes saved chats from before the last "Delete everything". False when that failed. */
  function removeOld(): Promise<boolean> {
    // Not a plain clear, which could take a chat that another tab began after the deletion.
    return queued(() => store.readChats(lastDeletion)).then(() => true, () => false)
  }

  return { ask, stop, newChat, refreshPast, openPast, removePast, undoRemove, removedElsewhere, clear, removeOld }
}
