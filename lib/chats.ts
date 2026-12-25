// @env browser
// Past chats in this browser's own database. A record is copied field by field, so a key, the model's thinking and the page's text never get in.
import { randomText } from './ai'
import type { Turn } from './ai'

export type ChatPage = { path: string, title: string }
export type SavedTurn = Pick<Turn, 'from' | 'text' | 'quote' | 'cut' | 'links'>
export type SavedChat = {
  id: string
  /** The last change. */
  at: number
  /** Where the first question was asked. */
  page: ChatPage
  turns: SavedTurn[]
  /** The tab that wrote it last. */
  tab: string
  /** The last "Delete everything" that tab knew of. A record with another one was written too late and is removed. */
  deleted: string | null
}

export const maxChats = 100
const name = 'chats'
let opening: Promise<IDBDatabase> | null = null

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    // Throws where the browser blocks storage.
    const request = indexedDB.open('boarding-score', 1)
    request.onupgradeneeded = () => request.result.createObjectStore(name, { keyPath: 'id' }).createIndex('at', 'at')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onclose = () => opening = null
      db.onversionchange = () => {
        db.close()
        opening = null
      }
      resolve(db)
    }
  }).catch((error) => {
    opening = null
    throw error
  })
  return opening
}

/** Resolves once everything `work` asked for is written. */
async function run(mode: IDBTransactionMode, work: (store: IDBObjectStore) => void): Promise<void> {
  const transaction = (await database()).transaction(name, mode)
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error)
    work(transaction.objectStore(name))
  })
}

/** The last "Delete everything" in any tab. Asked inside each step, because it can change while the database opens. */
type LastDeletion = () => string | null

/** Newest first. */
export async function readChats(deletion: LastDeletion): Promise<SavedChat[]> {
  let all: SavedChat[] = []
  await run('readwrite', (store) => {
    store.index('at').getAll().onsuccess = (event) => {
      all = (event.target as IDBRequest<SavedChat[]>).result
      const now = deletion()
      for (const { id, deleted } of all) if (deleted !== now) store.delete(id)
    }
  })
  return all.filter(({ deleted }) => deleted === deletion()).reverse()
}

/**
 * `seen` is the last change this tab knows of, or null for a chat that was never saved.
 * Returns the id it was saved under, which is a new one when another tab went on with the same chat, so neither loses words.
 * Returns null when the chat was deleted meanwhile.
 */
export async function writeChat(chat: SavedChat, seen: number | null, deletion: LastDeletion): Promise<string | null> {
  let id: string | null = chat.id
  await run('readwrite', (store) => {
    store.get(chat.id).onsuccess = (event) => {
      const existing = (event.target as IDBRequest<SavedChat | undefined>).result
      if (chat.deleted !== deletion() || (!existing && seen !== null)) {
        id = null
        return
      }
      if (existing && existing.tab !== chat.tab && existing.at !== seen) id = randomText()
      store.put({ ...chat, id })
      store.index('at').getAllKeys().onsuccess = (keys) => {
        (keys.target as IDBRequest<IDBValidKey[]>).result.slice(0, -maxChats).forEach(key => store.delete(key))
      }
    }
  })
  return id
}

export const removeChat = (id: string): Promise<void> => run('readwrite', store => store.delete(id))
export const clearChats = (): Promise<void> => run('readwrite', store => store.clear())
