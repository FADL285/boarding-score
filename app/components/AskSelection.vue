<script setup lang="ts">
import { onKeyStroke, useEventListener } from '@vueuse/core'
import { maxQuestion } from '~~/lib/ai'
import type { Selected } from '~/composables/useSelectedText'

const props = defineProps<{ selected: Selected | null }>()
const emit = defineEmits<{ ask: [text: string, quote: string] }>()

const id = useId()
const route = useRoute()
const box = useTemplateRef('box')
const button = useTemplateRef('button')
const field = useTemplateRef('field')
const question = ref('')
/** The selection being asked about. Typing in the field clears the browser's own, so it is kept here. */
const asking = shallowRef<Selected | null>(null)
const dismissed = shallowRef<Selected | null>(null)
const shown = computed(() => asking.value ?? (props.selected === dismissed.value ? null : props.selected))
const place = ref({ top: '0', left: '0' })

const edge = 8
/** Above the first selected line, or below the last one when there is no room. Measured from the top of the document, so it scrolls with the text. */
function put(): void {
  if (!box.value || !shown.value) return
  const { offsetWidth: width, offsetHeight: height } = box.value
  const { range } = shown.value
  const first = [...range.getClientRects()].find(rect => rect.width > 0) ?? range.getBoundingClientRect()
  const left = Math.max(edge, Math.min(first.left + first.width / 2 - width / 2, document.documentElement.clientWidth - width - edge))
  const above = first.top - height - edge
  const top = above >= edge ? above : Math.min(range.getBoundingClientRect().bottom + edge, innerHeight - height - edge)
  place.value = { top: `${top + scrollY}px`, left: `${left + scrollX}px` }
}
watch([shown, asking], put, { flush: 'post' })
useEventListener('resize', put)

/** Keeps the text marked while the field has the focus. A browser without this feature only loses the mark. */
watch(asking, (now) => {
  if (!('highlights' in CSS)) return
  if (now) CSS.highlights.set('asked', new Highlight(now.range))
  else CSS.highlights.delete('asked')
})
onUnmounted(close)

function close(): void {
  asking.value = null
  question.value = ''
}
function start(): void {
  asking.value = props.selected
  void nextTick(() => field.value?.focus({ preventScroll: true }))
}
function send(): void {
  const text = question.value.trim()
  if (!text || !asking.value) return
  const quote = asking.value.text
  getSelection()?.removeAllRanges()
  close()
  emit('ask', text, quote)
}
function enter(event: KeyboardEvent): void {
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  send()
}
onKeyStroke('Escape', () => {
  if (!asking.value) return void (dismissed.value = props.selected)
  // One step back: the text is selected again, with the button above it.
  const { range } = asking.value
  close()
  getSelection()?.removeAllRanges()
  getSelection()?.addRange(range)
  void nextTick(() => setTimeout(() => button.value?.focus({ preventScroll: true })))
})
// A question that is being written stays.
useEventListener(document, 'pointerdown', ({ target }) => {
  if (!question.value.trim() && !box.value?.contains(target as Node)) close()
})
watch(() => route.path, close)
</script>

<template>
  <div
    v-if="shown"
    ref="box"
    class="ask-selection"
    :style="place"
    data-ask-selection
  >
    <button
      v-if="!asking"
      ref="button"
      type="button"
      class="ask-selection-button"
      @pointerdown.prevent
      @click="start"
    >
      <UIcon
        name="i-lucide-message-circle"
        class="size-5 shrink-0"
      />
      {{ $t('askAi.selection.button') }}
    </button>
    <form
      v-else
      class="flex w-80 max-w-[calc(100vw-1rem)] items-end gap-2 p-2"
      @submit.prevent="send"
    >
      <label
        :for="`${id}-question`"
        class="sr-only"
      >{{ $t('askAi.selection.question') }}</label>
      <textarea
        :id="`${id}-question`"
        ref="field"
        v-model="question"
        rows="1"
        dir="auto"
        enterkeyhint="send"
        :placeholder="$t('askAi.selection.hint')"
        :maxlength="maxQuestion"
        class="field block max-h-36 w-full field-sizing-content resize-none py-2.5"
        @keydown.enter="enter"
      />
      <button
        type="submit"
        class="chat-send"
        :aria-label="$t('askAi.send')"
        :disabled="!question.trim()"
      >
        <UIcon
          name="i-lucide-arrow-up"
          class="size-5"
        />
      </button>
    </form>
  </div>
</template>
