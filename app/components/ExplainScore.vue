<script setup lang="ts" generic="Answers extends { age: number, birthDate: string | null }">
import { useClipboard, useMounted } from '@vueuse/core'
import sources from '~~/data/sources.json'
import { promptData, promptParts, promptText } from '~~/lib/prompt'
import { allOf } from '~~/lib/core'
import type { Assessment, Outcome } from '~~/lib/types'

const props = defineProps<{
  country: 'australia' | 'canada' | 'austria' | 'germany'
  /** One for each rule version shown on the page. */
  results: { name?: string, assessment: Assessment<Answers> }[]
  answers: Answers
  rules: object
  today: string
  /** For a page with its own sentence about the conditions. Otherwise it comes from the checks. */
  conditions?: string
  checks: { id: string, outcome: Outcome }[]
  raises: { text: string, deltas: { value: number }[] }[]
  /** Comparisons the page has already worked out, for the chat. */
  notes?: string[]
}>()

const { t, locale } = useI18n()
const { signed, amount, day } = useFormats()
const ready = useMounted()
const { browserModel } = useRuntimeConfig().public
const listed = computed(() => new Intl.ListFormat(locale.value, { type: 'conjunction' }))

function describe({ score }: Assessment<Answers>, index: number): string[] {
  if (score.mode === 'not_needed') return [t('explain.notNeeded')]
  const { guaranteed, possible, factors } = score
  const top = factors.filter(factor => factor.points > 0).sort((a, b) => b.points - a.points).slice(0, 3)
  const best = props.raises.filter(row => (row.deltas[index]?.value ?? 0) > 0)
    .sort((a, b) => b.deltas[index]!.value - a.deltas[index]!.value)[0]
  const name = (id: string): string => t(`${props.country}.factor.${id}`)
  return [
    score.mode === 'ranking'
      ? t('explain.ranking', { score: guaranteed, max: amount(score.maximum ?? 0) })
      : score.threshold.kind === 'unconfirmed'
        ? t('explain.open', { score: guaranteed })
        : t(`explain.reached.${score.reached}`, { score: guaranteed, mark: score.threshold.value, short: score.threshold.value - guaranteed }),
    ...(top.length ? [t('explain.top', { list: listed.value.format(top.map(factor => t('explain.factor', { name: name(factor.id), points: factor.points }))) })] : []),
    ...factors.filter(factor => factor.cap !== null && factor.raw > factor.points)
      .map(factor => t('explain.capped', { name: name(factor.id), raw: factor.raw, cap: factor.cap })),
    ...((possible ?? 0) > guaranteed ? [t('explain.possible', { possible })] : []),
    ...(best ? [t('explain.raise', { text: best.text, delta: signed(best.deltas[index]!.value) })] : [])
  ]
}
const paragraphs = computed(() => props.results.map(({ name, assessment }, index) => ({ name, text: describe(assessment, index).join(' ') })))
const others = computed(() => {
  // The paragraph above already covers the points.
  const checks = props.checks.filter(check => check.id !== 'points')
  const count = (outcome: Outcome): number => checks.filter(check => check.outcome === outcome).length
  const [failed, unknown] = [count('not_met'), count('unknown')]
  return [
    props.conditions ?? t(`explain.conditions.${allOf(checks.map(check => check.outcome))}`),
    ...(failed ? [t('explain.failed', { count: failed })] : []),
    ...(unknown ? [t('explain.unknown', { count: unknown })] : [])
  ].join(' ')
})

const open = ref(false)
const titles = computed(() => ({
  intro: t('explain.prompt.intro', { date: day(props.today) }), answers: t('explain.prompt.answers'), results: t('explain.prompt.results'),
  rules: t('explain.prompt.rules'), sources: t('explain.prompt.sources'), question: t('explain.prompt.question')
}))
const badge = (official: boolean): string => t(official ? 'source.official' : 'source.secondary')
const parts = computed(() => promptParts(props.answers, props.results.map(result => result.assessment), props.rules, sources, props.today))
const prompt = computed(() => promptText(titles.value, badge, parts.value))
/** Rebuilt for each question, so it always holds the answers on the page. */
const material = () => ({ instructions: titles.value.intro, data: promptData(titles.value, badge, parts.value) })
const { enabled } = useAi()
const { open: chatOpen, offer } = useChatPage()
offer(() => [
  ...paragraphs.value.map(({ name, text }, index) => `${name ? `${name}: ` : ''}${text} ${t('askAi.age', { age: parts.value.results[index]!.age })}`),
  `${others.value} ${t('askAi.apart')}`,
  ...(props.raises.length
    ? [`\n## ${t('calc.raise.title')}`, ...props.raises.map(({ text, deltas }) =>
        `- ${text}: ${deltas.map(({ value }, index) => [props.results[index]?.name, signed(value)].filter(Boolean).join(' ')).join('. ')}`)]
    : []),
  ...(props.notes ?? [])
].join('\n').replace(/[\u2066-\u2069]/g, ''))
const { copy, copied } = useClipboard({ legacy: true, copiedDuring: 4000 })
/** Home pages only. Answers never go in an address. */
const apps = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/' },
  { name: 'Gemini', url: 'https://gemini.google.com/' }
]
</script>

<template>
  <section
    class="grid gap-x-16 gap-y-10 lg:grid-cols-[1.12fr_1fr]"
    data-explain
    data-not-sent
  >
    <div>
      <h2 class="text-2xl font-semibold">
        {{ $t('explain.title') }}
      </h2>
      <p
        v-for="paragraph in paragraphs"
        :key="paragraph.name"
        class="mt-3 max-w-[68ch]"
      >
        <b
          v-if="paragraph.name"
          class="font-semibold"
        >{{ paragraph.name }}:</b>
        {{ paragraph.text }}
      </p>
      <p class="mt-3 max-w-[68ch]">
        {{ others }}
      </p>
    </div>
    <div :inert="!ready">
      <h2 class="text-2xl font-semibold">
        {{ $t('explain.ask.title') }}
      </h2>
      <p class="mt-3 max-w-[68ch] text-muted">
        {{ $t('explain.ask.text') }}
      </p>
      <details
        class="mt-2"
        @toggle="open = ($event.target as HTMLDetailsElement).open"
      >
        <summary class="min-h-11 cursor-pointer py-2 font-semibold">
          {{ $t('explain.ask.show') }}
        </summary>
        <template v-if="open">
          <label
            for="prompt"
            class="sr-only"
          >{{ $t('explain.ask.label') }}</label>
          <textarea
            id="prompt"
            readonly
            rows="12"
            dir="auto"
            class="field block w-full py-3 text-sm"
            :value="prompt"
          />
          <button
            type="button"
            class="chip mt-3 font-semibold"
            @click="copy(prompt)"
          >
            {{ $t(copied ? 'explain.ask.copied' : 'explain.ask.copy') }}
          </button>
          <p
            role="status"
            class="sr-only"
          >
            {{ copied ? $t('explain.ask.copied') : '' }}
          </p>
          <p class="mt-3 text-[15px] text-muted">
            {{ $t('explain.ask.paste') }}
          </p>
          <p class="flex flex-wrap gap-x-5">
            <ExternalLink
              v-for="app in apps"
              :key="app.name"
              :href="app.url"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-11 items-center underline underline-offset-4"
            >
              {{ app.name }}
            </ExternalLink>
          </p>
        </template>
      </details>
      <button
        v-if="enabled.length"
        type="button"
        class="chip mt-3 font-semibold"
        @click="chatOpen = true"
      >
        {{ $t('askAi.about') }}
      </button>
      <AskBrowser
        v-if="browserModel && locale === 'en'"
        class="mt-8"
        :material="material"
        :links="parts.sources.map(source => source.url)"
      />
    </div>
  </section>
</template>
