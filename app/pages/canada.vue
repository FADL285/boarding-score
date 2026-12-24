<script setup lang="ts">
import draws from '~~/data/draws.json'
import { canadaRules } from '~~/lib/canada'
import type { CanadaAnswers } from '~~/lib/canada'
import type { Check, Factor } from '~~/lib/types'

const { t } = useI18n()
const { years, day, signed, amount } = useFormats()
const { today, isSaved, canUndo, answers, assessment, change, tryOut, undo, clear } = useCanada()

/** A new form for each deletion, so a refused birth date goes too. */
const deletions = ref(0)

useSeoMeta({ title: () => t('canada.title'), description: () => t('canada.lead') })

const score = computed(() => assessment.value.score)
/** One line for ten points, rounded on the running total so the barcode always matches the score. */
const lines = computed(() => {
  let total = 0
  return score.value.factors.map(({ points }) => {
    const before = Math.round(total / 10)
    total += points
    return Math.round(total / 10) - before
  })
})

const raises = computed(() => assessment.value.suggestions.map(({ change, params, answers: patch, delta }) => ({
  key: `${change}-${params.clb ?? params.years ?? ''}`,
  text: t(`canada.change.${change}`, { clb: params.clb ?? '', years: typeof params.years === 'number' ? years(params.years) : '' }),
  patch: patch as Partial<CanadaAnswers>,
  deltas: [{ value: delta }]
})))

const shared = ['outside_quebec', 'results_valid', 'admissible']
const checksOf = (check: Check): Check[] => 'checks' in check ? check.checks : []
const withText = (checks: Check[]) => checks.flatMap(check => 'reason' in check ? [{ ...check, text: reasonText(check.reason) }] : [])
const programs = computed(() => checksOf(assessment.value.eligibility).map(program => ({
  id: program.id,
  outcome: program.outcome,
  grid: 'score' in program && program.score?.mode === 'points' ? program.score : null,
  checks: withText(checksOf(program).filter(check => !shared.includes(check.id)))
})))
const general = computed(() => withText(checksOf(checksOf(assessment.value.eligibility)[0]!).filter(check => shared.includes(check.id))))
const rules = { worker: canadaRules.programs.worker, experience: canadaRules.programs.experience, trades: canadaRules.programs.trades }

const reasonText = ({ id, params }: { id: string, params?: Record<string, string | number> }) =>
  t(`canada.check.${id}`, { ...params, ...(typeof params?.amount === 'number' ? { amount: amount(params.amount) } : {}) })
const parts = (factor: Factor) => factor.children.filter(child => child.points > 0)

const reportUrl = `https://github.com/FADL285/boarding-score/issues/new?title=${encodeURIComponent(`Wrong number: Canada, ${canadaRules.crs.id}`)}&body=${encodeURIComponent(`Rule and source: ${canadaRules.crs.id} (${canadaRules.crs.sources.join(', ')})\n\nWhich number is wrong, and what does the official page say?\n`)}`
</script>

<template>
  <div class="pb-14 lg:pb-0">
    <div class="grid gap-x-16 gap-y-7 lg:grid-cols-[1fr_1.12fr] lg:grid-rows-[auto_1fr]">
      <CalculatorHead
        :title="$t('canada.title')"
        :lead="$t('canada.lead')"
        :saved="isSaved"
        @clear="clear(); deletions++"
      />

      <CanadaForm
        :key="deletions"
        class="order-3"
        :answers="answers"
        :today="today"
        @change="change"
      />

      <div class="contents lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block">
        <div class="contents tall:sticky tall:top-4 lg:block">
          <ScoreTicket
            class="order-2"
            :to="$t('routes.canada.name')"
            :scores="[{ id: 'crs', label: $t('canada.short'), value: score.guaranteed }]"
            :lines="lines"
            :mark="null"
            :caption="$t('canada.barcode')"
          >
            <div class="mt-5 grid grid-cols-2 gap-4">
              <div>
                <h2 class="text-sm text-paper-dim">
                  {{ $t('canada.ranking') }}
                </h2>
                <p
                  class="text-6xl leading-tight font-bold sm:text-7xl"
                  data-score="crs"
                >
                  <RollingNumber :value="score.guaranteed" />
                </p>
                <p class="mt-1 text-[15px] leading-snug">
                  {{ $t('canada.noMark', { max: amount(canadaRules.crs.maximum) }) }}
                </p>
              </div>
              <div>
                <h2 class="text-sm text-paper-dim">
                  {{ $t('canada.programs.title') }}
                </h2>
                <ul class="mt-2 space-y-2">
                  <li
                    v-for="program in programs"
                    :key="program.id"
                    class="leading-snug"
                    :data-program="program.id"
                  >
                    <span class="block text-[15px] font-semibold">{{ $t(`canada.programs.${program.id}`) }}</span>
                    <span class="text-sm text-paper-dim">{{ $t(`outcome.${program.outcome}`) }}</span>
                  </li>
                </ul>
              </div>
            </div>
          </ScoreTicket>

          <RaiseList
            class="order-4 lg:mt-8"
            :rows="raises"
            :can-undo="canUndo"
            @try="tryOut"
            @undo="undo"
          />
        </div>
      </div>
    </div>

    <section class="mt-12">
      <h2 class="text-2xl font-semibold">
        {{ $t('canada.programs.heading') }}
      </h2>
      <p class="mt-1 max-w-[68ch] text-muted">
        {{ $t(`canada.overall.${assessment.outcome}`) }}
      </p>
      <div class="mt-5 grid gap-x-10 gap-y-8 lg:grid-cols-3">
        <section
          v-for="program in programs"
          :key="program.id"
        >
          <h3 class="text-lg font-semibold">
            {{ $t(`canada.programs.${program.id}`) }}
          </h3>
          <CheckList
            class="mt-1"
            :checks="program.checks"
          />
          <details
            v-if="program.grid"
            class="mt-2 text-[15px]"
          >
            <summary class="min-h-11 cursor-pointer py-2">
              {{ $t('canada.grid.title', { score: program.grid.guaranteed }) }}
            </summary>
            <dl>
              <div
                v-for="factor in program.grid.factors"
                :key="factor.id"
                class="flex justify-between gap-4 border-b border-default py-2"
              >
                <dt>
                  {{ $t(`canada.factor.${factor.id}`) }}
                  <span
                    v-if="factor.cap !== null && factor.raw > factor.points"
                    class="block text-sm text-muted"
                  >{{ $t('calc.points.cap', { raw: factor.raw, cap: factor.cap }) }}</span>
                </dt>
                <dd class="tabular-nums">
                  {{ factor.points }}
                </dd>
              </div>
            </dl>
          </details>
          <p class="mt-3 text-muted">
            <SourceNote :value="rules[program.id as keyof typeof rules]" />
          </p>
        </section>
      </div>
      <h3 class="mt-8 text-lg font-semibold">
        {{ $t('canada.programs.general') }}
      </h3>
      <CheckList :checks="general" />
      <p class="mt-3 text-muted">
        {{ $t('canada.programs.funds') }} <SourceNote :value="canadaRules.funds" />
      </p>
    </section>

    <div class="mt-12 grid gap-x-16 gap-y-12 lg:grid-cols-[1.12fr_1fr]">
      <section>
        <h2 class="text-2xl font-semibold">
          {{ $t('calc.points.title') }}
        </h2>
        <table class="mt-4 w-full border-collapse tabular-nums">
          <thead>
            <tr class="border-b border-default text-[15px] text-muted">
              <th
                scope="col"
                class="py-2 text-start font-medium"
              >
                {{ $t('calc.points.factor') }}
              </th>
              <th
                scope="col"
                class="py-2 ps-3 text-end font-medium"
              >
                {{ $t('canada.points') }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="factor in score.factors"
              :key="factor.id"
              class="border-b border-default align-top"
            >
              <th
                scope="row"
                class="py-3 text-start font-medium"
              >
                {{ $t(`canada.factor.${factor.id}`) }}
                <span
                  v-for="part in parts(factor)"
                  :key="part.id"
                  class="block text-sm font-normal text-muted"
                >{{ $t(`canada.factor.${part.id}`) }}: {{ part.points }}</span>
                <span
                  v-if="factor.combine === 'highest' && parts(factor).length > 1"
                  class="block text-sm font-normal text-muted"
                >{{ $t('canada.highest') }}</span>
                <span
                  v-if="factor.cap !== null && factor.raw > factor.points"
                  class="block text-sm font-normal text-muted"
                >{{ $t('calc.points.cap', { raw: factor.raw, cap: factor.cap }) }}</span>
              </th>
              <td class="py-3 ps-3 text-end">
                {{ factor.points }}
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="font-bold">
              <th
                scope="row"
                class="py-3 text-start"
              >
                {{ $t('calc.points.total') }}
              </th>
              <td class="py-3 ps-3 text-end">
                {{ score.guaranteed }}
              </td>
            </tr>
          </tfoot>
        </table>
        <p class="mt-3 text-muted">
          <SourceNote :value="canadaRules.crs" />
        </p>
        <a
          :href="reportUrl"
          class="mt-2 inline-flex min-h-11 items-center underline underline-offset-4"
        >{{ $t('calc.points.report') }}</a>
      </section>

      <section>
        <h2 class="text-2xl font-semibold">
          {{ $t('calc.assumptions') }}
        </h2>
        <ul class="mt-1 list-disc space-y-1 ps-5 text-[15px] text-muted">
          <li
            v-for="item in assessment.assumptions"
            :key="item.id"
          >
            {{ $t(`canada.assumption.${item.id}`, { date: day(String(item.params?.date ?? today)) }) }}
          </li>
        </ul>
        <p
          v-for="item in assessment.ageChanges.items"
          :key="item.affects"
          class="mt-3 text-[15px] text-muted"
        >
          <b class="font-semibold text-default">{{ $t(item.affects === 'grid' ? 'canada.grid.short' : 'canada.short') }}:</b>
          {{ $t(item.date ? 'calc.age.scoreOn' : 'calc.age.score', { age: item.age, delta: signed(item.delta ?? 0), date: item.date ? day(item.date) : '' }) }}
        </p>
      </section>
    </div>

    <section class="mt-12">
      <h2 class="text-2xl font-semibold">
        {{ $t('canada.draws.title') }}
      </h2>
      <p class="mt-1 max-w-[68ch] text-muted">
        {{ $t('canada.draws.text') }}
      </p>
      <table class="mt-4 w-full border-collapse tabular-nums">
        <thead>
          <tr class="border-b border-default align-bottom text-[15px] text-muted">
            <th
              scope="col"
              class="py-2 text-start font-medium"
            >
              {{ $t('canada.draws.round') }}
            </th>
            <th
              scope="col"
              class="hidden py-2 ps-3 text-end font-medium sm:table-cell"
            >
              {{ $t('canada.draws.invitations') }}
            </th>
            <th
              scope="col"
              class="py-2 ps-3 text-end font-medium"
            >
              {{ $t('canada.draws.cutoff') }}
            </th>
            <th
              scope="col"
              class="py-2 ps-3 text-end font-medium"
            >
              {{ $t('canada.draws.yours') }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="round in draws.rounds"
            :key="round.number"
            class="border-b border-default"
          >
            <th
              scope="row"
              class="py-3 text-start font-medium"
            >
              {{ $t(`canada.category.${round.category}`) }}
              <span class="block text-sm font-normal text-muted">{{ $t('canada.draws.when', { number: round.number, date: day(round.date) }) }}</span>
            </th>
            <td class="hidden py-3 ps-3 text-end sm:table-cell">
              {{ amount(round.invitations) }}
            </td>
            <td class="py-3 ps-3 text-end">
              {{ round.cutoff }}
            </td>
            <td class="py-3 ps-3 text-end">
              <span
                v-if="round.date < canadaRules.crs.from"
                class="text-sm text-muted"
              >{{ $t('canada.draws.earlier') }}</span>
              <template v-else>
                {{ signed(score.guaranteed - round.cutoff) }}
              </template>
            </td>
          </tr>
        </tbody>
      </table>
      <p class="mt-3 text-muted">
        <SourceNote :value="draws" />
      </p>
    </section>

    <div class="mt-12 grid gap-x-10 gap-y-7 border-t border-default pt-8 md:grid-cols-3">
      <section
        v-for="note in ['canada.invitation', 'canada.changed', 'scam'] as const"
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
