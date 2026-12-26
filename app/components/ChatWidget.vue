<script setup lang="ts">
import { useEventListener, useIntervalFn, useMounted, useScroll } from '@vueuse/core'
import { freeModel, maxQuestion, providers } from '~~/lib/ai'
import type { SavedChat } from '~~/lib/chats'
import type { Material } from '~/composables/useAi'

const { t } = useI18n()
const route = useRoute()
const localePath = useLocalePath()
const id = useId()
const ready = useMounted()
const { connection, chat, draft, agreed, connect, ask, stop, newChat, past, refreshPast, openPast } = useAi()
const { date } = useFormats()
const { open, calculator, summary, read, reader } = useChatPage()

const company = computed(() => connection.value && providers[connection.value.provider])
const free = computed(() => connection.value?.model === freeModel)
const model = computed(() => free.value ? t('connect.freeName') : company.value?.models.find(item => item.id === connection.value?.model)?.name)
const terms = computed(() => free.value ? freeModel : connection.value?.provider ?? '')
const unpaid = computed(() => chat.value.problem === 'credit' && connection.value?.provider === 'openrouter' && !free.value)
const suggestions = computed(() => {
  if (draft.quote) return ['explain']
  return calculator.value ? ['raise', 'missing', ...(String(route.name).startsWith('canada') ? ['rounds'] : [])] : ['summary', 'unknown']
})

const panel = useTemplateRef('panel')
const agreeButton = useTemplateRef('agree')
const field = useTemplateRef('field')
const log = useTemplateRef('log')
const { arrivedState } = useScroll(log, { offset: { bottom: 40 } })

/** The saved chats take the place of the open one inside the same window. */
const listing = ref(false)
const back = useTemplateRef('back')
const pastButton = useTemplateRef('pastButton')
/** How many saved chats an empty chat offers. */
const fewPast = 3
async function list(show: boolean): Promise<void> {
  listing.value = show
  if (show) void refreshPast()
  await nextTick()
  if (show) back.value?.focus()
  else (pastButton.value ?? log.value)?.focus()
}
function reopen(saved: SavedChat): void {
  openPast(saved)
  listing.value = false
  consent.value = false
  answered.value = false
  scrollDown()
  // Not the field: on a phone its keyboard would cover the chat that was asked for.
  void nextTick(() => log.value?.focus())
}
const elsewhere = computed(() => chat.value.page && localePath(chat.value.page.path) !== route.path ? localePath(chat.value.page.path) : null)

const question = toRef(draft, 'text')
const { selected, touch } = useSelectedText()
/** Asks at once where nothing stands in the way. Otherwise the question waits in its field. */
function askAbout(text: string, quote: string): void {
  Object.assign(draft, { text, quote })
  listing.value = false
  open.value = true
  void send()
}
// A phone may clear the selection between the touch and the click.
let pressed = ''
function press(): void {
  pressed = selected.value?.text ?? ''
}
function openChat({ detail }: MouseEvent): void {
  const quote = detail ? pressed : selected.value?.text
  if (quote) {
    draft.quote = quote
    getSelection()?.removeAllRanges()
  }
  listing.value = false
  open.value = true
}
const consent = ref(false)
/** What would be sent, while the visitor decides. It follows the calculator behind the chat. */
const offered = shallowRef<Material | null>(null)
let latest = 0
async function prepare(): Promise<void> {
  const turn = ++latest
  offered.value = null
  if (!consent.value) return
  await nextTick()
  const material = await read()
  if (turn === latest) offered.value = material
}
watch([consent, summary], prepare)
// Some answers change the page without changing the result.
useEventListener('input', ({ target }) => {
  if (consent.value && !panel.value?.contains(target as Node)) void prepare()
})
watch(offered, async (now) => {
  await nextTick()
  if (now && (document.activeElement === document.body || panel.value?.contains(document.activeElement))) agreeButton.value?.focus()
})
const answered = ref(false)

// A phone gives the chat the whole screen, so the page behind it has to stay still.
// The panel is watched too, because a button on the page can ask for the chat before it has loaded.
watch([open, panel], ([now, element]) => {
  if (!now) return element?.close()
  if (!element || element.open) return
  listing.value = false
  void refreshPast()
  if (matchMedia('(min-width: 40rem)').matches) element.show()
  else element.showModal()
  scrollDown()
}, { flush: 'post' })
onMounted(() => {
  // An open window cannot change between the two forms.
  useEventListener(matchMedia('(min-width: 40rem)'), 'change', () => open.value = false)
})
/** A link inside the chat leads to a page that a phone would otherwise keep covered. */
watch(() => route.path, () => {
  consent.value = false
  if (panel.value?.matches(':modal')) open.value = false
})
useEventListener('keydown', (event) => {
  if (event.key === 'Escape' && panel.value?.contains(document.activeElement)) open.value = false
})

function scrollDown(): void {
  void nextTick(() => log.value?.scrollTo({ top: log.value.scrollHeight }))
}
// Follows the reply only while the visitor is at its end.
/** The end of what the model is thinking, starting at a whole word. */
const thinking = computed(() => {
  const { thoughts } = chat.value.work
  return thoughts.length > 240 ? `… ${thoughts.slice(-240).replace(/^\S*\s+/, '')}` : thoughts
})
watch([() => chat.value.draft, thinking, () => chat.value.work.pages.length], () => {
  if (arrivedState.bottom) scrollDown()
})
watch([() => chat.value.turns.length, consent, () => chat.value.problem], scrollDown)

const seconds = ref(0)
const { pause, resume } = useIntervalFn(() => seconds.value++, 1000, { immediate: false })
watch(() => chat.value.busy, (busy) => {
  seconds.value = 0
  if (busy) resume()
  else pause()
})

async function send(text = question.value.trim(), material?: Material): Promise<void> {
  if (!text || !connection.value || chat.value.busy) return
  if (!agreed.has(terms.value)) {
    question.value = text
    consent.value = true
    return
  }
  answered.value = false
  const { quote } = draft
  Object.assign(draft, { text: '', quote: '' })
  field.value?.focus()
  const mine = chat.value
  const done = await ask(material ? Promise.resolve(material) : read(), reader, text, quote)
  // A new chat may have taken its place meanwhile.
  if (chat.value !== mine) return
  answered.value = done
  // The two belong together, so a newer selection does not get an older question.
  if (!done && connection.value && !draft.text) Object.assign(draft, { text, quote })
}
function agree(): void {
  // Exactly what the visitor could look at.
  const material = offered.value
  if (!material) return
  agreed.add(terms.value)
  consent.value = false
  // The field is open again only after this update.
  void nextTick(() => send(undefined, material))
}
/** The question is still in its field. The free models' own conditions come before it is sent. */
async function useFree(): Promise<void> {
  if (!connection.value) return
  const { provider, key, remember } = connection.value
  connect(provider, key, remember, freeModel)
  chat.value.problem = null
  await nextTick()
  await send()
}
function refuse(): void {
  consent.value = false
  void nextTick(() => field.value?.focus())
}
/** Enter sends, Shift and Enter start a new line. An Enter that picks a word on a keyboard with suggestions does neither. */
function enter(event: KeyboardEvent): void {
  if (event.shiftKey || event.isComposing) return
  event.preventDefault()
  void send()
}
function restart(): void {
  newChat()
  draft.quote = ''
  answered.value = false
  field.value?.focus()
}
// The consent names one company, so it closes when the company changes or everything is deleted.
watch(connection, (now) => {
  consent.value = false
  if (!now) Object.assign(draft, { text: '', quote: '' })
})
</script>

<template>
  <div
    v-if="ready"
    data-ask
  >
    <AskSelection
      :selected="touch ? null : selected"
      @ask="askAbout"
    />
    <button
      type="button"
      class="chat-button"
      aria-haspopup="dialog"
      :aria-label="$t(touch && selected ? 'askAi.selection.button' : 'askAi.title')"
      :aria-expanded="open"
      @pointerdown="press"
      @click="openChat"
    >
      <UIcon
        name="i-lucide-message-circle"
        class="size-5 shrink-0"
      />
      <span v-if="touch && selected">{{ $t('askAi.selection.button') }}</span>
      <template v-else>
        <span class="sm:hidden">{{ $t('askAi.short') }}</span>
        <span class="max-sm:hidden">{{ $t('askAi.title') }}</span>
      </template>
    </button>
    <dialog
      ref="panel"
      class="chat-panel"
      :aria-labelledby="`${id}-title`"
      @close="open = false"
    >
      <div class="flex items-start gap-1 border-b border-default py-3 ps-5 pe-2">
        <button
          v-if="listing"
          ref="back"
          type="button"
          class="chat-icon -ms-3"
          :aria-label="$t('askAi.past.back')"
          :title="$t('askAi.past.back')"
          @click="list(false)"
        >
          <UIcon
            name="i-lucide-arrow-left"
            class="size-5 rtl:rotate-180"
          />
        </button>
        <div
          class="me-auto"
          :class="listing ? 'pt-2.5' : 'pt-1.5'"
        >
          <h2
            :id="`${id}-title`"
            class="font-semibold"
          >
            {{ $t(listing ? 'askAi.past.title' : 'askAi.title') }}
          </h2>
          <p
            v-if="!listing"
            class="text-sm text-muted"
          >
            {{ $t(calculator ? 'askAi.with.result' : 'askAi.with.page') }}
          </p>
        </div>
        <button
          v-if="!listing && past.length"
          ref="pastButton"
          type="button"
          class="chat-icon"
          :aria-label="$t('askAi.past.title')"
          :title="$t('askAi.past.title')"
          @click="list(true)"
        >
          <UIcon
            name="i-lucide-history"
            class="size-5"
          />
        </button>
        <button
          v-if="!listing && chat.turns.length"
          type="button"
          class="chat-icon"
          :aria-label="$t('askAi.new')"
          :title="$t('askAi.new')"
          @click="restart"
        >
          <UIcon
            name="i-lucide-square-pen"
            class="size-5"
          />
        </button>
        <button
          type="button"
          class="chat-icon"
          :aria-label="$t('askAi.close')"
          @click="open = false"
        >
          <UIcon
            name="i-lucide-x"
            class="size-5"
          />
        </button>
      </div>

      <PastChats
        v-if="listing"
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-2"
        @open="reopen"
      />
      <div
        v-show="!listing"
        ref="log"
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4"
        tabindex="0"
        role="region"
        :aria-label="$t('askAi.log')"
      >
        <ul
          v-if="company && !chat.turns.length && !consent"
          class="space-y-2"
        >
          <li
            v-for="item in suggestions"
            :key="item"
          >
            <button
              type="button"
              class="chip text-start"
              @click="send($t(`askAi.suggest.${item}`))"
            >
              {{ $t(`askAi.suggest.${item}`) }}
            </button>
          </li>
        </ul>
        <ol
          v-if="chat.turns.length"
          class="space-y-5"
        >
          <li
            v-for="(turn, index) in chat.turns"
            :key="index"
          >
            <h3
              class="text-sm text-muted"
              :class="{ 'sr-only': turn.from === 'visitor' }"
            >
              {{ $t(turn.from === 'ai' ? 'askAi.reply' : 'askAi.you') }}
            </h3>
            <AiReply
              v-if="turn.from === 'ai'"
              class="mt-1"
              :text="turn.text"
              :links="turn.links ?? []"
            />
            <template v-else>
              <p
                v-if="turn.quote"
                dir="auto"
                class="chat-quote ms-auto mb-1.5 max-w-[88%]"
              >
                {{ turn.quote }}
              </p>
              <p
                dir="auto"
                class="chat-question"
              >
                {{ turn.text }}
              </p>
            </template>
            <details
              v-if="turn.work && (turn.work.thoughts || turn.work.pages.length)"
              class="mt-1 text-sm text-muted"
            >
              <summary class="min-h-11 cursor-pointer py-3">
                {{ $t('askAi.how', { count: turn.work.seconds }) }}
              </summary>
              <ChatWork :work="turn.work" />
              <p
                v-if="turn.work.thoughts"
                dir="auto"
                class="mt-2 max-h-60 overflow-y-auto wrap-anywhere whitespace-pre-line"
                tabindex="0"
              >
                {{ turn.work.thoughts }}
              </p>
            </details>
            <p
              v-if="turn.cut"
              class="mt-2 text-sm text-muted"
            >
              {{ $t('askAi.cut') }}
            </p>
            <p
              v-if="chat.earlier?.turns === index + 1"
              data-earlier
              class="mt-5 border-t border-default pt-3 text-sm text-muted"
            >
              {{ $t('askAi.past.note', { date: date(chat.earlier.at) }) }}
              <NuxtLink
                v-if="elsewhere"
                :to="elsewhere"
                class="underline underline-offset-4"
              >{{ $t('askAi.past.page') }}</NuxtLink>
            </p>
          </li>
          <li v-if="chat.busy">
            <h3 class="text-sm text-muted">
              {{ $t(chat.draft ? 'askAi.writing' : 'askAi.waiting') }}
              <span
                class="tabular-nums"
                aria-hidden="true"
              >{{ $t('askAi.seconds', { count: seconds }) }}</span>
            </h3>
            <ChatWork
              class="mt-1 text-sm text-muted"
              :work="chat.work"
            />
            <p
              v-if="thinking && !chat.draft"
              dir="auto"
              class="mt-2 border-s-2 border-default ps-3 text-sm wrap-anywhere text-muted"
              data-thinking
            >
              {{ thinking }}
            </p>
            <AiReply
              v-if="chat.draft"
              class="mt-1"
              :text="chat.draft"
              :links="[]"
            />
          </li>
        </ol>
        <p
          v-if="chat.unsaved && chat.turns.length && !chat.busy"
          class="mt-5 text-sm text-muted"
        >
          {{ $t('askAi.past.unsaved') }}
        </p>
        <div
          v-if="!company"
          :class="{ 'mt-5': chat.turns.length }"
        >
          <div
            v-if="draft.text || draft.quote"
            class="mb-5"
          >
            <p
              v-if="draft.quote"
              dir="auto"
              class="chat-quote ms-auto mb-1.5 max-w-[88%]"
            >
              {{ draft.quote }}
            </p>
            <p
              v-if="draft.text"
              dir="auto"
              class="chat-question"
            >
              {{ draft.text }}
            </p>
            <p class="mt-3 font-semibold">
              {{ $t('askAi.selection.kept') }}
            </p>
          </div>
          <p>{{ $t('askAi.text') }}</p>
          <NuxtLink
            :to="localePath('/connect')"
            class="chip mt-4 font-semibold"
          >{{ $t('askAi.link') }}</NuxtLink>
        </div>
        <section
          v-if="past.length && !listing && !chat.turns.length && !consent"
          class="mt-8"
          :aria-labelledby="`${id}-past`"
        >
          <h3
            :id="`${id}-past`"
            class="text-sm text-muted"
          >
            {{ $t('askAi.past.title') }}
          </h3>
          <PastChats
            :limit="fewPast"
            @open="reopen"
          />
          <button
            type="button"
            class="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
            @click="list(true)"
          >
            {{ $t('askAi.past.all') }}
          </button>
        </section>
        <div
          v-if="consent && company"
          role="group"
          :aria-labelledby="`${id}-consent`"
          :class="{ 'mt-5': chat.turns.length }"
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
          <p
            v-if="free"
            class="mt-2"
          >
            {{ $t('connect.free') }}
          </p>
          <details class="mt-1">
            <summary class="min-h-11 cursor-pointer py-2">
              {{ $t('askAi.consent.see') }}
            </summary>
            <p
              dir="auto"
              class="text-sm wrap-anywhere whitespace-pre-line text-muted"
            >
              {{ offered?.data }}
            </p>
          </details>
          <div class="mt-2 flex flex-wrap gap-2">
            <button
              ref="agree"
              type="button"
              class="chat-agree"
              :disabled="!offered"
              @click="agree"
            >
              {{ $t('askAi.consent.agree') }}
            </button>
            <button
              type="button"
              class="chip"
              @click="refuse"
            >
              {{ $t('askAi.consent.cancel') }}
            </button>
          </div>
        </div>
        <div
          v-if="chat.problem"
          role="alert"
          class="mt-5"
        >
          <p class="font-semibold">
            {{ unpaid ? $t('askAi.unpaid.text', { model }) : $t(`askAi.problem.${chat.problem}`) }}
          </p>
          <button
            v-if="unpaid"
            type="button"
            class="chat-agree mt-3"
            @click="useFree"
          >
            {{ $t('askAi.unpaid.button') }}
          </button>
        </div>
      </div>

      <form
        v-if="company"
        v-show="!listing"
        class="border-t-2 border-dashed border-default px-4 pt-3 pb-3"
        @submit.prevent="send()"
      >
        <label
          :for="`${id}-question`"
          class="sr-only"
        >{{ $t('askAi.question') }}</label>
        <div
          v-if="draft.quote"
          class="mb-2 flex items-start gap-1"
        >
          <p
            dir="auto"
            class="chat-quote me-auto mt-2.5"
          >
            {{ draft.quote }}
          </p>
          <button
            type="button"
            class="chat-icon shrink-0"
            :aria-label="$t('askAi.selection.remove')"
            :title="$t('askAi.selection.remove')"
            :disabled="consent"
            @click="draft.quote = ''; field?.focus()"
          >
            <UIcon
              name="i-lucide-x"
              class="size-5"
            />
          </button>
        </div>
        <div class="flex items-end gap-2">
          <textarea
            :id="`${id}-question`"
            ref="field"
            v-model="question"
            autofocus
            rows="1"
            dir="auto"
            enterkeyhint="send"
            :placeholder="$t('askAi.hint')"
            :maxlength="maxQuestion"
            :disabled="consent"
            class="field block max-h-36 w-full field-sizing-content resize-none py-2.5"
            @keydown.enter="enter"
          />
          <button
            v-if="chat.busy"
            type="button"
            class="chat-send"
            :aria-label="$t('askAi.stop')"
            :title="$t('askAi.stop')"
            @click="stop"
          >
            <UIcon
              name="i-lucide-square"
              class="size-5"
            />
          </button>
          <button
            v-else
            type="submit"
            class="chat-send"
            :aria-label="$t('askAi.send')"
            :disabled="!question.trim() || consent"
          >
            <UIcon
              name="i-lucide-arrow-up"
              class="size-5"
            />
          </button>
        </div>
        <p class="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted">
          <span>{{ $t('askAi.using', { model, company: company.name }) }}</span>
          <NuxtLink
            :to="localePath('/connect')"
            class="inline-flex min-h-11 items-center underline underline-offset-4"
          >{{ $t('askAi.change') }}</NuxtLink>
        </p>
        <p class="text-sm leading-snug text-muted">
          {{ $t('askAi.trust') }}
        </p>
      </form>
      <p
        role="status"
        class="sr-only"
      >
        {{ chat.busy ? $t('askAi.waiting') : answered ? $t('askAi.ready') : '' }}
      </p>
    </dialog>
  </div>
</template>
