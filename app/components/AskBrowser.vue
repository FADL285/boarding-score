<script setup lang="ts">
import { useEventListener } from '@vueuse/core'
import { maxQuestion } from '~~/lib/ai'
import { askBrowserModel, browserModelProblem, browserModelState } from '~~/lib/browser-model'
import type { BrowserModelProblem } from '~~/lib/browser-model'

const props = defineProps<{
  material: () => { instructions: string, data: string }
  /** The only addresses a reply may link to. */
  links: string[]
}>()

const id = useId()
const state = ref<'none' | 'download' | 'ready'>('none')
const question = ref('')
const asked = ref('')
const reply = ref('')
const downloaded = ref<number | null>(null)
const problem = ref<BrowserModelProblem | null>(null)
const work = shallowRef<AbortController | null>(null)

onMounted(async () => {
  state.value = await browserModelState()
})
onUnmounted(() => work.value?.abort())
// Another tab deleted everything. A null key means that all storage was cleared.
useEventListener('storage', ({ key }) => {
  if (key !== deletedItem && key !== null) return
  work.value?.abort()
  question.value = asked.value = reply.value = ''
})

async function send(): Promise<void> {
  const text = question.value.trim()
  if (!text || work.value) return
  const current = work.value = new AbortController()
  asked.value = text
  reply.value = ''
  problem.value = null
  try {
    reply.value = await askBrowserModel(props.material(), text, current.signal, (share) => {
      downloaded.value = state.value === 'download' && share < 1 ? share : null
    })
    if (reply.value) question.value = ''
    else problem.value = 'empty'
  } catch (error) {
    if (!current.signal.aborted) problem.value = browserModelProblem(error)
  }
  work.value = null
  downloaded.value = null
  state.value = await browserModelState()
}
</script>

<template>
  <section
    v-if="state !== 'none'"
    :aria-labelledby="`${id}-title`"
    data-browser-model
  >
    <h2
      :id="`${id}-title`"
      class="text-2xl font-semibold"
    >
      {{ $t('askBrowser.title') }}
    </h2>
    <p class="mt-3 max-w-[68ch] text-muted">
      {{ $t('askBrowser.text') }}
    </p>
    <p
      v-if="state === 'download'"
      class="mt-3 max-w-[68ch]"
    >
      {{ $t('askBrowser.size') }}
    </p>
    <div
      v-if="reply"
      class="mt-4 space-y-1 border-y border-default py-4"
    >
      <p
        dir="auto"
        class="wrap-anywhere text-muted"
      >
        {{ asked }}
      </p>
      <h3 class="text-sm font-semibold text-muted">
        {{ $t('askAi.reply') }}
      </h3>
      <AiReply
        :text="reply"
        :links="links"
      />
    </div>
    <form
      class="mt-4"
      @submit.prevent="send"
    >
      <label
        :for="`${id}-question`"
        class="block font-semibold"
      >{{ $t('askBrowser.question') }}</label>
      <textarea
        :id="`${id}-question`"
        v-model="question"
        rows="3"
        :maxlength="maxQuestion"
        :disabled="work !== null"
        class="field mt-2 block w-full py-3"
      />
      <button
        v-if="work"
        type="button"
        class="chip mt-3 font-semibold"
        @click="work.abort()"
      >
        {{ $t('askAi.stop') }}
      </button>
      <button
        v-else
        type="submit"
        class="chip mt-3 font-semibold"
      >
        {{ $t(state === 'download' ? 'askBrowser.download' : 'askAi.send') }}
      </button>
    </form>
    <label
      v-if="downloaded !== null"
      class="mt-3 block"
    >
      {{ $t('askBrowser.downloading') }}
      <progress
        class="block w-full"
        :value="downloaded"
      />
    </label>
    <p
      role="status"
      class="mt-3"
      :class="{ 'sr-only': !work }"
    >
      {{ work ? $t('askAi.waiting') : reply ? $t('askAi.ready') : '' }}
    </p>
    <p
      v-if="problem"
      role="alert"
      class="mt-3 font-semibold"
    >
      {{ $t(`askBrowser.problem.${problem}`) }}
    </p>
    <p class="mt-3 text-[15px] text-muted">
      {{ $t('askAi.trust') }}
    </p>
  </section>
</template>
