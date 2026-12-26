import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AiFailed } from '../lib/ai'
import type { Live, Prompt, Turn } from '../lib/ai'
import type { SavedChat } from '../lib/chats'
import { createConversation, emptyChat } from '../lib/conversation'
import type { Material, Send } from '../lib/conversation'

beforeEach(() => vi.useFakeTimers({ now: 1_000_000 }))
afterEach(() => vi.useRealTimers())

const page = { path: '/canada', title: 'Canada' }
const source = 'https://www.canada.ca/points/'
const material: Material = { instructions: 'RULES', data: 'DATA', links: [source], page }
const settle = () => vi.advanceTimersByTimeAsync(0)

/** One browser: the saved chats and the last deletion, which its tabs share. The rules are those of lib/chats.ts, and the browser tests run the real one. */
function browser() {
  const records = new Map<string, SavedChat>()
  const steps: string[] = []
  const shared = { deletion: null as string | null, blocked: false }
  const open = async (step: string) => {
    steps.push(step)
    await Promise.resolve()
    if (shared.blocked) throw new Error('blocked')
  }
  const store: Parameters<typeof createConversation>[0]['store'] = {
    async readChats(deletion) {
      await open('read')
      for (const [id, { deleted }] of records) if (deleted !== deletion()) records.delete(id)
      return [...records.values()].sort((a, b) => b.at - a.at)
    },
    async writeChat(saved, seen, deletion) {
      await open('write')
      const existing = records.get(saved.id)
      if (saved.deleted !== deletion() || (!existing && seen !== null)) return null
      const id = existing && existing.at !== seen ? `${saved.id}-copy` : saved.id
      records.set(id, structuredClone({ ...saved, id }))
      return id
    },
    async removeChat(id, seen) {
      await open('remove')
      const existing = records.get(id)
      if (!existing || (seen !== undefined && existing.at !== seen)) return null
      records.delete(id)
      return existing
    }
  }
  function tab() {
    const chat = { value: emptyChat() }
    const past = { value: [] as SavedChat[] }
    const known = { deletion: shared.deletion }
    const told: string[] = []
    const talk = createConversation({ chat, past, store, lastDeletion: () => shared.deletion, knownDeletion: () => known.deletion, tell: id => told.push(id) })
    /** A question whose reply the test writes itself. */
    async function ask(text: string, quote = '') {
      let live!: Live
      let prompt!: Prompt
      let reply!: (turn: Turn) => void
      let fail!: (error: unknown) => void
      const done = talk.ask((given, signal, hear) => {
        [prompt, live] = [given, hear]
        return new Promise((resolve, reject) => {
          [reply, fail] = [resolve, reject]
          signal.addEventListener('abort', () => reject(signal.reason))
        })
      }, Promise.resolve(material), found => ({ name: 'read_page', description: '', parameters: {}, run: async () => {
        found('Fees', ['https://fees.example/'])
        return ''
      } }), text, quote)
      await settle()
      return { done, live, prompt, reply: (words: string) => reply({ from: 'ai', text: words }), fail }
    }
    async function answered(text: string, words: string) {
      const { done, reply } = await ask(text)
      reply(words)
      await done
      await settle()
    }
    const askWith = (send: Send) => talk.ask(send, Promise.resolve(material), vi.fn(), 'Second', '')
    return { ...talk, chat, past, known, told, ask, askWith, answered }
  }
  return { records, steps, shared, tab }
}

it('shows a reply as it arrives, then saves only the words and the links in them', async () => {
  const { records, tab } = browser()
  const { ask, chat, past } = tab()
  const { done, live, prompt, reply } = await ask('Why?', '67 points')
  expect(prompt).toMatchObject({ instructions: 'RULES', data: 'DATA', turns: [{ from: 'visitor', text: 'Why?', quote: '67 points' }] })
  live.thoughts!('Let me see')
  live.text!('Because')
  expect(chat.value).toMatchObject({ busy: true, draft: 'Because', work: { thoughts: 'Let me see' } })
  await prompt.tool!.run({})
  await vi.advanceTimersByTimeAsync(3000)
  reply(`Because of ${source}`)
  expect(await done).toBe(true)
  expect(chat.value).toMatchObject({ busy: false, draft: '', problem: null })
  expect(chat.value.turns[1]!.work).toEqual({ thoughts: 'Let me see', pages: ['Fees'], switched: false, seconds: 3 })
  await settle()
  expect([...records.values()]).toEqual([{ id: chat.value.id, at: chat.value.seen, page, deleted: null, turns: [
    { from: 'visitor', text: 'Why?', quote: '67 points' },
    { from: 'ai', text: `Because of ${source}`, links: [source] }
  ] }])
  expect(past.value).toHaveLength(1)
})

it('takes one question at a time', async () => {
  const { chat, ask, askWith } = browser().tab()
  const { done, reply } = await ask('First')
  const send = vi.fn()
  expect(await askWith(send)).toBe(false)
  expect(send).not.toHaveBeenCalled()
  reply('Yes.')
  await done
  expect(chat.value.turns.map(({ text }) => text)).toEqual(['First', 'Yes.'])
})

it('takes a failed question back, says why, and saves nothing', async () => {
  const { records, tab } = browser()
  const { ask, chat } = tab()
  for (const [error, problem] of [[new AiFailed('credit'), 'credit'], [new Error('other'), 'failed']] as const) {
    const { done, fail } = await ask('Why?')
    fail(error)
    expect(await done).toBe(false)
    expect(chat.value).toMatchObject({ turns: [], page: null, busy: false, problem })
  }
  await settle()
  expect(records.size).toBe(0)
})

it('keeps the words that came before Stop, and ignores the late ones', async () => {
  const { records, tab } = browser()
  const { ask, stop, chat } = tab()
  const { done, live } = await ask('Why?')
  live.text!('Because ')
  stop()
  live.text!('Because of late words')
  expect(await done).toBe(true)
  await settle()
  expect(chat.value).toMatchObject({ busy: false, problem: null })
  expect([...records.values()][0]!.turns[1]).toEqual({ from: 'ai', text: 'Because', cut: true, links: [] })
})

it('stops before the first word without calling it a problem', async () => {
  const { records, tab } = browser()
  const { ask, stop, chat } = tab()
  const { done } = await ask('Why?')
  stop()
  expect(await done).toBe(false)
  await settle()
  expect(chat.value).toMatchObject({ turns: [], problem: null })
  expect(records.size).toBe(0)
})

it('saves a long reply every two seconds while it arrives', async () => {
  const { records, steps, tab } = browser()
  const { ask } = tab()
  const { live } = await ask('Why?')
  for (const text of ['One', 'One two', 'One two three']) {
    live.text!(text)
    await vi.advanceTimersByTimeAsync(1000)
  }
  expect(steps).toEqual(['write', 'write'])
  expect([...records.values()].map(({ turns }) => turns.at(-1))).toEqual([{ from: 'ai', text: 'One two three', cut: true, links: [] }])
})

it('removes the half reply it saved when the question fails in the end', async () => {
  const { records, tab } = browser()
  const { ask, chat } = tab()
  const { done, live, fail } = await ask('Why?')
  live.text!('Beca')
  await settle()
  expect(records.size).toBe(1)
  fail(new AiFailed('failed'))
  await done
  await settle()
  expect(records.size).toBe(0)
  expect(chat.value.seen).toBeNull()
})

it('saves a reply under its own chat when a new one took its place', async () => {
  const { records, tab } = browser()
  const { ask, newChat, chat } = tab()
  const { done, live } = await ask('Why?')
  const { id } = chat.value
  live.text!('Because')
  newChat()
  await done
  await settle()
  expect(chat.value.turns).toEqual([])
  expect([...records.keys()]).toEqual([id])
})

it('deletes a chat during its reply: stops, saves, then deletes', async () => {
  const { records, steps, tab } = browser()
  const { ask, answered, removePast, past, chat, told } = tab()
  await answered('Why?', 'Because.')
  const { id } = chat.value
  const { live } = await ask('And then?')
  steps.length = 0
  live.text!('Then')
  const removed = await removePast(past.value[0]!)
  await settle()
  expect(steps.slice(0, 2)).toEqual(['write', 'remove'])
  expect(removed?.turns).toHaveLength(4)
  expect(records.size).toBe(0)
  expect(chat.value.turns).toEqual([])
  expect(told).toEqual([id])
})

it('takes a deletion back, but not after everything was deleted', async () => {
  const { records, shared, tab } = browser()
  const { answered, removePast, undoRemove, past } = tab()
  await answered('Why?', 'Because.')
  const removed = (await removePast(past.value[0]!))!
  expect(past.value).toEqual([])
  expect(await undoRemove(removed)).toBe(true)
  expect(past.value).toEqual([removed])
  await removePast(removed)
  shared.deletion = '1'
  expect(await undoRemove(removed)).toBe(false)
  expect(records.size).toBe(0)
})

it('saves nothing after everything was deleted, even before this tab hears of it', async () => {
  const { records, shared, tab } = browser()
  const { ask, answered, known, clear, removeOld, chat, past } = tab()
  await answered('Old', 'Reply')
  const { done, live, reply } = await ask('Why?')
  live.text!('Because')
  shared.deletion = '1'
  reply('Because of late words')
  await done
  await settle()
  expect(chat.value.unsaved).toBe(true)
  expect(records.size).toBe(0)

  known.deletion = '1'
  clear()
  expect(await removeOld()).toBe(true)
  expect([chat.value.turns, past.value]).toEqual([[], []])
  await answered('New', 'Reply')
  expect(records.size).toBe(1)
})

it('brings a saved chat back and continues it without changing the saved copy first', async () => {
  const { records, tab } = browser()
  const { answered, newChat, openPast, chat, past } = tab()
  await answered('Why?', 'Because.')
  const [saved] = past.value
  newChat()
  openPast(saved!)
  expect(chat.value).toMatchObject({ id: saved!.id, page, seen: saved!.at, earlier: { turns: 2, at: saved!.at } })
  const opened = chat.value
  openPast(saved!)
  expect(chat.value).toBe(opened)
  await answered('And then?', 'Then.')
  expect(saved!.turns).toHaveLength(2)
  expect([...records.values()].map(({ turns }) => turns.length)).toEqual([4])
})

it('keeps both when two tabs continue one chat', async () => {
  const { records, tab } = browser()
  const [one, two] = [tab(), tab()]
  await one.answered('Why?', 'Because.')
  await two.refreshPast()
  two.openPast(two.past.value[0]!)
  await one.answered('One?', 'One.')
  await two.answered('Two?', 'Two.')
  expect([...records.values()].map(({ turns }) => turns.map(({ text }) => text).slice(2))).toEqual([['One?', 'One.'], ['Two?', 'Two.']])
  expect(two.chat.value.id).not.toBe(one.chat.value.id)
})

it('closes the open chat when another tab deletes it, and no other chat', async () => {
  const { tab } = browser()
  const { answered, removedElsewhere, chat } = tab()
  await answered('Why?', 'Because.')
  removedElsewhere('another')
  expect(chat.value.turns).toHaveLength(2)
  removedElsewhere(chat.value.id)
  expect(chat.value.turns).toEqual([])
})

it('works without storage, and says that nothing is saved', async () => {
  const { shared, tab } = browser()
  shared.blocked = true
  const { answered, chat, past, removePast, removeOld } = tab()
  await answered('Why?', 'Because.')
  expect(chat.value).toMatchObject({ unsaved: true, problem: null })
  expect(chat.value.turns).toHaveLength(2)
  expect(past.value).toEqual([])
  const old = { id: 'old', at: 1, page, turns: [], deleted: null }
  await expect(removePast(old)).rejects.toThrow('blocked')
  expect(await removeOld()).toBe(false)
})

it('does not save a question asked before this tab heard that everything was deleted', async () => {
  const { records, shared, tab } = browser()
  const { answered, chat } = tab()
  shared.deletion = '1'
  await answered('Why?', 'Because.')
  expect(chat.value.unsaved).toBe(true)
  expect(records.size).toBe(0)
})

it('clears the screen without touching the saved chats', async () => {
  const { records, tab } = browser()
  const { answered, clear, chat, past } = tab()
  await answered('Why?', 'Because.')
  expect(past.value).toHaveLength(1)
  clear()
  expect([chat.value.turns, past.value]).toEqual([[], []])
  expect(records.size).toBe(1)
})
