<script setup lang="ts" generic="Answers extends { age: number, birthDate: string | null }">
import type { Assessment, PointsScore } from '~~/lib/types'

const props = defineProps<{
  country: 'austria' | 'germany'
  rules: { id: string, sources: string[], sourceType: string, lastVerified: string, threshold: number }
  assessment: Assessment<Answers> & { score: PointsScore | { mode: 'not_needed' } }
  answers: Answers
  today: string
  saved: boolean
  canUndo: boolean
}>()
defineEmits<{ clear: [], try: [patch: Partial<Answers>], undo: [] }>()

const { t } = useI18n()
const { day, signed, amount } = useFormats()

/** A new form for each deletion, so a refused birth date goes too. */
const deletions = ref(0)

usePageMeta(() => t(`${props.country}.title`), () => t(`${props.country}.lead`))

const score = computed(() => props.assessment.score.mode === 'points' ? props.assessment.score : null)
const scores = computed(() => [{ id: 'points', label: t('calc.points.points'), value: score.value?.guaranteed ?? t('calc.notNeeded') }])
const raises = computed(() => props.assessment.suggestions.map(({ change, answers, delta }) => ({
  key: change,
  text: t(`${props.country}.change.${change}`),
  patch: answers as Partial<Answers>,
  deltas: [{ value: delta }]
})))
const checks = computed(() => {
  const { eligibility } = props.assessment
  return ('checks' in eligibility ? eligibility.checks : []).flatMap(check => 'reason' in check
    ? [{ ...check, text: t(`${props.country}.check.${check.reason.id}`, { ...check.reason.params, amount: amount(Number(check.reason.params?.amount ?? 0)) }) }]
    : [])
})
const reportUrl = computed(() => `https://github.com/FADL285/boarding-score/issues/new?title=${encodeURIComponent(`Wrong number: ${props.country}, ${props.rules.id}`)}&body=${encodeURIComponent(`Rule and source: ${props.rules.id} (${props.rules.sources.join(', ')})\n\nWhich number is wrong, and what does the official page say?\n`)}`)
</script>

<template>
  <div class="pb-14 lg:pb-0">
    <div class="grid gap-x-16 gap-y-7 lg:grid-cols-[1fr_1.12fr] lg:grid-rows-[auto_1fr]">
      <CalculatorHead
        :title="$t(`${country}.title`)"
        :lead="$t(`${country}.lead`)"
        :saved="saved"
        :guide="country"
        @clear="$emit('clear'); deletions++"
      />

      <div
        :key="deletions"
        class="order-3"
      >
        <slot />
      </div>

      <div class="contents lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block">
        <div class="contents tall:sticky tall:top-4 lg:block">
          <ScoreTicket
            class="order-2"
            :to="$t(`routes.${country}.name`)"
            :scores="scores"
            :lines="score?.factors.map(factor => factor.points) ?? []"
            :mark="score && rules.threshold"
            :caption="score ? $t('calc.barcodeMark', { mark: rules.threshold }) : ''"
          >
            <div class="mt-5 grid grid-cols-2 gap-4">
              <div>
                <h2 class="text-sm text-paper-dim">
                  {{ $t('calc.score') }}
                </h2>
                <template v-if="score">
                  <p
                    class="text-6xl leading-tight font-bold sm:text-7xl"
                    data-score="points"
                  >
                    <RollingNumber :value="score.guaranteed" />
                  </p>
                  <p class="mt-1 text-[15px] leading-snug">
                    {{ $t(`calc.reached.${score.reached === 'met' ? 'met' : 'not_met'}`, { mark: rules.threshold, short: rules.threshold - score.guaranteed }) }}
                  </p>
                  <p
                    v-if="(score.possible ?? 0) > score.guaranteed"
                    class="mt-1 text-sm text-paper-dim"
                  >
                    {{ $t('calc.upToAnswers', { possible: score.possible }) }}
                  </p>
                </template>
                <p
                  v-else
                  class="mt-1 text-3xl leading-tight font-bold"
                  data-score="points"
                >
                  {{ $t('calc.notNeeded') }}
                </p>
              </div>
              <div>
                <h2 class="text-sm text-paper-dim">
                  {{ $t('calc.conditions') }}
                </h2>
                <p
                  class="mt-2 text-lg leading-snug font-semibold"
                  data-outcome
                >
                  {{ $t(`calc.overall.${assessment.outcome}`) }}
                </p>
              </div>
            </div>
          </ScoreTicket>

          <RaiseList
            v-if="score"
            class="order-4 lg:mt-8"
            :rows="raises"
            :can-undo="canUndo"
            @try="$emit('try', $event)"
            @undo="$emit('undo')"
          />
        </div>
      </div>
    </div>

    <ExplainScore
      class="mt-12"
      :country="country"
      :results="[{ assessment }]"
      :answers="answers"
      :rules="rules"
      :today="today"
      :checks="checks"
      :raises="raises"
    />

    <div class="mt-12 grid gap-x-16 gap-y-12 lg:grid-cols-[1.12fr_1fr]">
      <section v-if="score">
        <h2 class="text-2xl font-semibold">
          {{ $t('calc.points.title') }}
        </h2>
        <PointsTable
          class="mt-4"
          :country="country"
          :factors="score.factors"
          :total="score.guaranteed"
        />
        <p class="mt-3 text-muted">
          <SourceNote :value="rules" />
        </p>
        <ExternalLink
          :href="reportUrl"
          class="mt-2 inline-flex min-h-11 items-center underline underline-offset-4"
        >
          {{ $t('calc.points.report') }}
        </ExternalLink>
      </section>

      <section>
        <h2 class="text-2xl font-semibold">
          {{ $t(`${country}.conditions`) }}
        </h2>
        <CheckList
          class="mt-2"
          :checks="checks"
        />
        <slot name="sources">
          <p class="mt-3 text-muted">
            <SourceNote :value="rules" />
          </p>
        </slot>
        <h2 class="mt-9 text-2xl font-semibold">
          {{ $t('calc.assumptions') }}
        </h2>
        <ul class="mt-1 list-disc space-y-1 ps-5 text-[15px] text-muted">
          <li
            v-for="item in assessment.assumptions"
            :key="item.id"
          >
            {{ $t(`${country}.assumption.${item.id}`, { ...item.params, date: day(today) }) }}
          </li>
        </ul>
        <p
          v-for="item in assessment.ageChanges.items"
          :key="item.affects"
          :data-not-sent="item.date !== null ? 'birth' : undefined"
          class="mt-3 text-[15px] text-muted"
        >
          {{ $t(item.date ? 'calc.age.scoreOn' : 'calc.age.score', { age: item.age, delta: signed(item.delta ?? 0), date: item.date ? day(item.date) : '' }) }}
        </p>
      </section>
    </div>

    <div class="mt-12 grid gap-x-10 gap-y-7 border-t border-default pt-8 md:grid-cols-3">
      <section
        v-for="note in [`${country}.about`, `${country}.next`, 'scam']"
        :key="note"
      >
        <h2 class="text-lg font-semibold">
          {{ $t(`${note}.title`) }}
        </h2>
        <p class="mt-1 text-muted">
          {{ $t(`${note}.text`) }}
        </p>
      </section>
    </div>
  </div>
</template>
