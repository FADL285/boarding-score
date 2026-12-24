<script setup lang="ts">
import { freeModel, maxQuestion, providers } from '~~/lib/ai'

const props = defineProps<{
  country: string
  material: () => { instructions: string, data: string }
  /** The only addresses a reply may link to. */
  links: string[]
}>()

const { t } = useI18n()
const localePath = useLocalePath()
const id = useId()
const { enabled, connection, chats, agreed, ask, stop } = useAi()
const company = computed(() => connection.value && providers[connection.value.provider])
const model = computed(() => connection.value?.model === freeModel ? t('connect.freeName') : company.value?.models.find(item => item.id === connection.value?.model)?.name)
const chat = computed(() => chats[props.country])
const question = ref('')
const asking = ref(false)
const agreeButton = useTemplateRef('agree')
const status = ref<'waiting' | 'ready' | null>(null)

async function send(): Promise<void> {
  const text = question.value.trim()
  if (!text || !connection.value || chat.value?.busy) return
  if (!agreed.has(connection.value.provider)) {
    asking.value = true
    await nextTick()
    agreeButton.value?.focus()
    return
  }
  status.value = 'waiting'
  question.value = ''
  const answered = await ask(props.country, props.material(), text)
  status.value = answered ? 'ready' : null
  if (!answered && connection.value) question.value ||= text
}
function agree(): void {
  if (connection.value) agreed.add(connection.value.provider)
  asking.value = false
  void send()
}
// The consent names one company, so it closes when the company changes or everything is deleted.
watch(connection, (now) => {
  asking.value = false
  if (!now) question.value = ''
})
</script>

<template>
  <section
    v-if="enabled.length"
    :aria-labelledby="`${id}-title`"
    data-ask
  >
    <h2
      :id="`${id}-title`"
      class="text-2xl font-semibold"
    >
      {{ $t('askAi.title') }}
    </h2>
    <template v-if="!company">
      <p class="mt-3 max-w-[68ch] text-muted">
        {{ $t('askAi.text') }}
      </p>
      <NuxtLink
        :to="localePath('/connect')"
        class="chip mt-3 font-semibold"
      >{{ $t('askAi.link') }}</NuxtLink>
    </template>
    <template v-else>
      <p class="mt-2 flex flex-wrap items-center gap-x-3 text-muted">
        <span>{{ $t('askAi.using', { model, company: company.name }) }}</span>
        <NuxtLink
          :to="localePath('/connect')"
          class="inline-flex min-h-11 items-center underline underline-offset-4"
        >{{ $t('askAi.change') }}</NuxtLink>
      </p>
      <ol
        v-if="chat?.turns.length"
        class="space-y-5 border-t border-default py-4"
      >
        <li
          v-for="(turn, index) in chat.turns"
          :key="index"
        >
          <h3 class="text-sm font-semibold text-muted">
            {{ $t(turn.from === 'ai' ? 'askAi.reply' : 'askAi.you') }}
          </h3>
          <AiReply
            v-if="turn.from === 'ai'"
            class="mt-1"
            :text="turn.text"
            :links="links"
          />
          <p
            v-else
            dir="auto"
            class="mt-1 wrap-anywhere whitespace-pre-line"
          >
            {{ turn.text }}
          </p>
          <p
            v-if="turn.cut"
            class="mt-2 text-sm text-muted"
          >
            {{ $t('askAi.cut') }}
          </p>
        </li>
      </ol>
      <form @submit.prevent="send">
        <label
          :for="`${id}-question`"
          class="block font-semibold"
        >{{ $t('askAi.question') }}</label>
        <textarea
          :id="`${id}-question`"
          v-model="question"
          rows="3"
          dir="auto"
          :maxlength="maxQuestion"
          :disabled="chat?.busy || asking"
          class="field mt-2 block w-full py-3"
        />
        <button
          v-if="chat?.busy"
          type="button"
          class="chip mt-3 font-semibold"
          @click="stop"
        >
          {{ $t('askAi.stop') }}
        </button>
        <button
          v-else-if="!asking"
          type="submit"
          class="chip mt-3 font-semibold"
        >
          {{ $t('askAi.send') }}
        </button>
      </form>
      <div
        v-if="asking"
        role="group"
        :aria-labelledby="`${id}-consent`"
        class="mt-4 rounded-md bg-elevated p-4"
      >
        <h3
          :id="`${id}-consent`"
          class="font-semibold"
        >
          {{ $t('askAi.consent.title', { company: company.name }) }}
        </h3>
        <p class="mt-1">
          {{ $t('askAi.consent.text', { company: company.name }) }}
          <template v-if="connection?.provider === 'openrouter'">
            {{ $t('askAi.consent.passes') }}
          </template>
          <template v-if="connection?.provider === 'gemini'">
            {{ $t('connect.gemini') }}
          </template>
        </p>
        <div class="mt-3 flex flex-wrap gap-2">
          <button
            ref="agree"
            type="button"
            class="chip font-semibold"
            @click="agree"
          >
            {{ $t('askAi.consent.agree') }}
          </button>
          <button
            type="button"
            class="chip"
            @click="asking = false"
          >
            {{ $t('askAi.consent.cancel') }}
          </button>
        </div>
      </div>
      <p
        role="status"
        class="mt-3"
        :class="{ 'sr-only': status !== 'waiting' }"
      >
        {{ status ? $t(`askAi.${status}`) : '' }}
      </p>
      <p
        v-if="chat?.problem"
        role="alert"
        class="mt-3 font-semibold"
      >
        {{ $t(`askAi.problem.${chat.problem}`) }}
      </p>
      <p class="mt-3 text-[15px] text-muted">
        {{ $t('askAi.trust') }}
      </p>
    </template>
  </section>
</template>
