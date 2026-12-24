import { useEventListener, useLocalStorage } from '@vueuse/core'

/** Visitor input kept in this browser only. Nothing is stored until something changes. */
export function useSaved<T extends object>(key: string, initial: T, read: (stored: unknown) => T) {
  const saved = useLocalStorage<T | null>(`boarding-score:${key}`, null, {
    initOnMounted: true,
    serializer: {
      read: (raw) => {
        try {
          return read(JSON.parse(raw))
        } catch {
          return null
        }
      },
      write: value => JSON.stringify(value)
    }
  })
  const state = computed<T>(() => saved.value ?? initial)
  /** The stored answers before and after a trial. Any later change, even in another tab, ends the undo. */
  const trial = shallowRef<{ before: string, after: string } | null>(null)
  const canUndo = computed(() => trial.value !== null)
  watch(saved, (value) => {
    if (JSON.stringify(value) !== trial.value?.after) trial.value = null
  }, { flush: 'sync' })

  function change(patch: Partial<T>): void {
    trial.value = null
    saved.value = { ...state.value, ...patch }
  }
  /** Like `change`, but can be undone until the next one. */
  function tryOut(patch: Partial<T>): void {
    const before = JSON.stringify(saved.value)
    change(patch)
    trial.value = { before, after: JSON.stringify(saved.value) }
  }
  function undo(): void {
    if (trial.value) saved.value = JSON.parse(trial.value.before) as T | null
    trial.value = null
  }
  function clear(): void {
    trial.value = null
    saved.value = null
  }

  return { state, isSaved: computed(() => saved.value !== null), canUndo, change, tryOut, undo, clear }
}

/** The visitor's local date. The page is built ahead of time, so it is corrected once the page runs. */
export function useToday(): Ref<string> {
  const today = useState('today', () => new Date().toISOString().slice(0, 10))
  function refresh(): void {
    const now = new Date()
    today.value = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  }
  onMounted(() => {
    refresh()
    useEventListener(document, 'visibilitychange', refresh)
  })
  return today
}
