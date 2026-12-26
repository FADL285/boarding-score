<script setup lang="ts">
import { maxChats } from '~~/lib/chats'
import type { SavedChat } from '~~/lib/chats'

/** With a limit it is only a short list of ways back. Without one, chats can also be deleted. */
const { limit = 0 } = defineProps<{ limit?: number }>()
const emit = defineEmits<{ open: [chat: SavedChat] }>()

const { ago } = useFormats()
const { chat, past, removePast, undoRemove } = useAi()
const id = useId()
const list = useTemplateRef('list')

const removed = shallowRef<SavedChat | null>(null)
const failed = ref(false)
/** The deleted one keeps its place, so taking it back is where the visitor already looks. */
const rows = computed(() => limit
  ? past.value.slice(0, limit)
  : removed.value ? [...past.value, removed.value].sort((a, b) => b.at - a.at) : past.value)
const firstWords = ({ turns }: SavedChat): string => turns[0]?.text ?? ''

async function remove(saved: SavedChat): Promise<void> {
  failed.value = false
  try {
    const gone = await removePast(saved)
    // Another tab may have deleted everything meanwhile.
    removed.value = gone?.deleted === localStorage.getItem(deletedItem) ? gone : null
  } catch {
    failed.value = true
    return
  }
  await nextTick()
  list.value?.querySelector<HTMLElement>('[data-undo]')?.focus()
}
async function undo(saved: SavedChat): Promise<void> {
  failed.value = !await undoRemove(saved)
  if (failed.value) return
  removed.value = null
  await nextTick()
  list.value?.querySelector<HTMLElement>(`[data-chat="${saved.id}"]`)?.focus()
}
// Everything was deleted, perhaps in another tab, so there is nothing to take back.
watch(past, (now) => {
  if (!now.length && removed.value && localStorage.getItem(deletedItem) !== removed.value.deleted) removed.value = null
})
</script>

<template>
  <div>
    <p v-if="!rows.length">
      {{ $t('askAi.past.none') }}
    </p>
    <ul
      ref="list"
      class="divide-y divide-default"
    >
      <li
        v-for="saved in rows"
        :key="saved.id"
        class="flex items-center gap-1"
      >
        <template v-if="saved.id === removed?.id">
          <span
            :id="`${id}-deleted`"
            class="me-auto py-3 text-muted"
          >{{ $t('askAi.past.deleted') }}</span>
          <button
            type="button"
            data-undo
            class="chip font-semibold"
            :aria-describedby="`${id}-deleted ${id}-${saved.id}`"
            @click="undo(saved)"
          >
            {{ $t('askAi.past.undo') }}
          </button>
          <span
            :id="`${id}-${saved.id}`"
            class="sr-only"
          >{{ firstWords(saved) }}</span>
        </template>
        <template v-else>
          <button
            type="button"
            class="past-chat"
            :data-chat="saved.id"
            :aria-current="saved.id === chat.id || undefined"
            @click="emit('open', saved)"
          >
            <span
              dir="auto"
              class="line-clamp-2 font-semibold wrap-anywhere"
            >{{ firstWords(saved) }}</span>
            <span class="mt-0.5 flex gap-x-1.5 text-sm text-muted">
              <span class="inline-block shrink-0 first-letter:uppercase">{{ saved.id === chat.id ? $t('askAi.past.now') : ago(saved.at) }}</span>
              <span aria-hidden="true">·</span>
              <bdi class="truncate">{{ saved.page.title }}</bdi>
            </span>
          </button>
          <button
            v-if="!limit"
            type="button"
            class="chat-icon shrink-0"
            :aria-label="$t('askAi.past.delete', { question: firstWords(saved) })"
            :title="$t('askAi.past.deleteShort')"
            @click="remove(saved)"
          >
            <UIcon
              name="i-lucide-trash-2"
              class="size-5"
            />
          </button>
        </template>
      </li>
    </ul>
    <template v-if="!limit">
      <p
        v-if="failed"
        role="alert"
        class="mt-4 font-semibold"
      >
        {{ $t('askAi.past.failed') }}
      </p>
      <p class="mt-4 text-sm text-muted">
        {{ $t('askAi.past.where', { count: maxChats }) }}
      </p>
      <NuxtLink
        :to="$localePath('/connect')"
        class="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
      >{{ $t('connect.erase.title') }}</NuxtLink>
    </template>
  </div>
</template>
