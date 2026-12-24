// @env browser
// Asks the model built into the browser. Nothing leaves the device.

type Session = { prompt: (input: string, options: { signal: AbortSignal }) => Promise<string>, destroy: () => void }
type Languages = { expectedInputs: { type: 'text', languages: string[] }[], expectedOutputs: { type: 'text', languages: string[] }[] }
type LanguageModelApi = {
  availability: (options: Languages) => Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>
  create: (options: Languages & {
    initialPrompts: { role: 'system', content: string }[]
    signal: AbortSignal
    monitor: (target: EventTarget) => void
  }) => Promise<Session>
}
export type BrowserModelProblem = 'long' | 'empty' | 'download' | 'failed'

/** The model has no Arabic. */
const english: Languages = { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] }
const api = (): LanguageModelApi | undefined => (globalThis as { LanguageModel?: LanguageModelApi }).LanguageModel

export async function browserModelState(): Promise<'none' | 'download' | 'ready'> {
  const state = await api()?.availability(english).catch(() => 'unavailable') ?? 'unavailable'
  return state === 'unavailable' ? 'none' : state === 'available' ? 'ready' : 'download'
}

/** Call it from a click: the browser starts a download only then. `onDownload` gets a share from 0 to 1. */
export async function askBrowserModel(prompt: { instructions: string, data: string }, question: string, signal: AbortSignal, onDownload: (share: number) => void): Promise<string> {
  const session = await api()!.create({
    ...english,
    initialPrompts: [{ role: 'system', content: prompt.instructions }],
    signal,
    monitor: target => target.addEventListener('downloadprogress', event => onDownload((event as ProgressEvent).loaded))
  })
  try {
    return (await session.prompt(`${prompt.data}\n\n## My question\n${question}`, { signal })).trim()
  } finally {
    session.destroy()
  }
}

export function browserModelProblem(error: unknown): BrowserModelProblem {
  const name = error instanceof Error ? error.name : ''
  return name === 'QuotaExceededError' ? 'long' : name === 'NetworkError' ? 'download' : 'failed'
}
