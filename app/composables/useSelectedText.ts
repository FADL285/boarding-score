import { useEventListener } from '@vueuse/core'
import { maxQuote } from '~~/lib/ai'

export type Selected = { text: string, range: Range }

/** True when the range holds some of the element's own text, and does not only touch its edge. */
function reaches(range: Range, node: Node): boolean {
  if (!range.intersectsNode(node)) return false
  const part = document.createRange()
  part.selectNodeContents(node)
  if (range.compareBoundaryPoints(Range.START_TO_START, part) > 0) part.setStart(range.startContainer, range.startOffset)
  if (range.compareBoundaryPoints(Range.END_TO_END, part) < 0) part.setEnd(range.endContainer, range.endOffset)
  return part.toString().trim() !== ''
}

/** Text of the page only: a field, the chat, the header and the footer do not count, and neither does anything that gives away a birth date. */
function read(): Selected | null {
  const selection = getSelection()
  const main = document.querySelector('main')
  if (!main || !selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0).cloneRange()
  // Three clicks on the last line select up to the start of whatever follows the page.
  const outside = document.createRange()
  outside.setStartAfter(main)
  outside.setEnd(range.endContainer, range.endOffset)
  if (!main.contains(range.startContainer) || outside.toString().trim()) return null
  if ([...main.querySelectorAll('[data-not-sent="birth"]')].some(node => reaches(range, node))) return null
  const text = selection.toString().replace(/[\u2066-\u2069]/g, '').replace(/\n\s*\n/g, '\n').trim()
  return text ? { text: text.length > maxQuote ? `${text.slice(0, maxQuote).trimEnd()} …` : text, range } : null
}

export function useSelectedText() {
  const selected = shallowRef<Selected | null>(null)
  /** A phone shows its own menu beside the selection, so nothing of ours may go there. */
  const touch = ref(false)
  let dragging = false
  const update = (): void => {
    if (!dragging) selected.value = read()
  }

  useEventListener(document, 'selectionchange', update)
  useEventListener(document, 'pointerdown', ({ pointerType, target }) => {
    touch.value = pointerType === 'touch'
    dragging = !touch.value && !(target as Element).closest('[data-ask]')
    if (dragging) selected.value = null
  }, { capture: true })
  useEventListener(document, ['pointerup', 'pointercancel'], () => {
    dragging = false
    // A click inside the selection clears it only after this event.
    setTimeout(update)
  }, { capture: true })
  useEventListener(document, 'keydown', () => touch.value = false, { capture: true })

  return { selected, touch }
}
