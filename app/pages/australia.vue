<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import { australiaRules } from '~~/lib/australia'
import type { AustraliaAnswers } from '~~/lib/australia'
import type { Factor } from '~~/lib/types'

const { t } = useI18n()
const ready = useMounted()
const { years, day, signed } = useFormats()
const { today, isSaved, canUndo, answers, invite, trial, trials, invited, tests, change, tryOut, undo, changeInvite, clear } = useAustralia()

/** A new form for each deletion, so a refused birth date goes too. */
const deletions = ref(0)

usePageMeta(() => t('australia.title'), () => t('australia.lead'))

const first = computed(() => tests.value[0]!)
const checked = computed(() => invited.value?.assessment ?? first.value.assessment)
const checks = computed(() => 'checks' in checked.value.eligibility
  ? checked.value.eligibility.checks.flatMap(check => 'reason' in check ? [{ ...check, text: reasonText(check.reason) }] : [])
  : [])

const scores = computed(() => tests.value.map(({ version, assessment }) => ({ id: version.id, label: t(`australia.short.${version.id}`), value: assessment.score.guaranteed })))

/** The same factor under each test, or undefined where a test does not have it. */
const rows = computed(() => {
  const ids = [...new Set(tests.value.flatMap(({ assessment }) => assessment.score.factors.map(factor => factor.compareKey)))]
  return ids.map(id => ({ id, factors: tests.value.map(({ assessment }) => assessment.score.factors.find(factor => factor.compareKey === id)) }))
})
const chartMax = 50
const at = (points: number) => `${points / chartMax * 100}%`
const factorText = (factor: Factor) => {
  if (!factor.unresolved.length) return String(factor.points)
  return factor.points ? t('calc.points.range', { points: factor.points, possible: factor.possible }) : t('unconfirmed')
}

const raises = computed(() => {
  const merged = new Map<string, { change: string, params: Record<string, string | number>, patch: Partial<AustraliaAnswers>, deltas: number[] }>()
  tests.value.forEach(({ assessment }, index) => {
    for (const { change, params, answers: patch, delta } of assessment.suggestions) {
      const row = merged.get(change) ?? { change, params, patch, deltas: tests.value.map(() => 0) }
      row.deltas[index] = delta
      merged.set(change, row)
    }
  })
  return [...merged.values()]
    .sort((a, b) => Math.max(...b.deltas) - Math.max(...a.deltas))
    .map(({ change, params, patch, deltas }) => ({
      key: change,
      text: t(`australia.change.${change}`, typeof params.years === 'number' ? { years: years(params.years) } : {}),
      patch,
      deltas: deltas.map((value, index) => ({ label: t(`australia.short.${tests.value[index]!.version.id}`), value }))
    }))
})

const reasonText = (reason: { id: string, params?: Record<string, string | number> }) =>
  t(`australia.check.${reason.id}`, { ...reason.params, ...(typeof reason.params?.date === 'string' ? { date: day(reason.params.date) } : {}) })
const reportUrl = computed(() => `https://github.com/FADL285/boarding-score/issues/new?title=${encodeURIComponent(`Wrong number: Australia, ${tests.value.map(test => test.version.id).join(', ')}`)}&body=${encodeURIComponent(`Rule and source: ${tests.value.map(test => `${test.version.id} (${test.version.sources.join(', ')})`).join('; ')}\n\nWhich number is wrong, and what does the official page say?\n`)}`)
</script>

<template>
  <div class="pb-14 lg:pb-0">
    <div class="grid gap-x-16 gap-y-7 lg:grid-cols-[1fr_1.12fr] lg:grid-rows-[auto_1fr]">
      <CalculatorHead
        :title="$t('australia.title')"
        :lead="$t('australia.lead')"
        :saved="isSaved"
        guide="australia"
        @clear="clear(); deletions++"
      />

      <div class="order-3">
        <AustraliaForm
          :key="deletions"
          :answers="answers"
          :today="today"
          @change="change"
        />
        <details
          class="py-4"
          :inert="!ready"
          :open="Boolean(invite.date)"
        >
          <summary class="min-h-11 cursor-pointer py-2 font-semibold">
            {{ $t('australia.invite.title') }}
          </summary>
          <p class="text-[15px] text-muted">
            {{ $t('australia.invite.note') }}
          </p>
          <div class="mt-3 flex flex-wrap gap-4">
            <label>
              <span class="block text-[15px]">{{ $t('australia.invite.date') }}</span>
              <input
                type="date"
                class="field mt-1"
                :value="invite.date"
                @change="changeInvite({ date: ($event.target as HTMLInputElement).value })"
              >
            </label>
            <label>
              <span class="block text-[15px]">{{ $t('australia.invite.apply') }}</span>
              <input
                type="date"
                class="field mt-1"
                :value="invite.application"
                @change="changeInvite({ application: ($event.target as HTMLInputElement).value })"
              >
            </label>
            <label>
              <span class="block text-[15px]">{{ $t('australia.invite.score') }}</span>
              <input
                type="number"
                inputmode="numeric"
                min="1"
                max="300"
                class="field mt-1 w-28"
                :value="invite.score"
                @change="changeInvite({ score: Math.round(Number(($event.target as HTMLInputElement).value)) || null })"
              >
            </label>
          </div>
          <TickField
            class="mt-2"
            :model-value="invite.relationshipChanged"
            :label="$t('australia.invite.relationship')"
            @update:model-value="changeInvite({ relationshipChanged: $event })"
          />
          <p
            role="alert"
            class="font-semibold text-warm"
          >
            <template v-if="invited?.error">
              {{ $t(`australia.invite.${invited.error}`) }}
            </template>
          </p>
        </details>
      </div>

      <div class="contents lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block">
        <div class="contents tall:sticky tall:top-4 lg:block">
          <ScoreTicket
            class="order-2"
            :to="`${$t('routes.australia.name')} ${answers.visa}`"
            :scores="scores"
            :lines="first.assessment.score.factors.map(factor => factor.points)"
            :mark="first.version.passMark.value"
            :caption="first.version.passMark.value === null ? $t('calc.barcodePlain') : $t('calc.barcode', { mark: first.version.passMark.value })"
          >
            <div class="mt-5 grid grid-cols-2 gap-4">
              <div
                v-for="{ version, assessment } in tests"
                :key="version.id"
              >
                <h2 class="text-sm text-paper-dim">
                  {{ $t(`australia.version.${version.id}`) }}
                </h2>
                <p
                  class="text-6xl leading-tight font-bold sm:text-7xl"
                  :data-score="version.id"
                >
                  <RollingNumber :value="assessment.score.guaranteed" />
                </p>
                <p class="mt-1 text-[15px] leading-snug">
                  <template v-if="assessment.score.threshold.kind === 'fixed'">
                    {{ $t(`calc.reached.${assessment.score.reached === 'met' ? 'met' : 'not_met'}`, { mark: assessment.score.threshold.value, short: assessment.score.threshold.value - assessment.score.guaranteed }) }}
                  </template>
                  <strong v-else>{{ $t('calc.noMark') }}</strong>
                </p>
                <p
                  v-if="assessment.score.unresolved.length"
                  class="mt-1 text-sm leading-snug text-paper-dim"
                >
                  {{ $t('calc.upTo', { possible: assessment.score.possible }) }}
                </p>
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

    <ExplainScore
      class="mt-12"
      country="australia"
      :results="tests.map(({ version, assessment }) => ({ name: $t(`australia.version.${version.id}`), assessment }))"
      :answers="answers"
      :rules="australiaRules"
      :today="today"
      :checks="checks"
      :raises="raises"
    />

    <section class="mt-12">
      <h2 class="text-2xl font-semibold">
        {{ $t('calc.points.title') }}
      </h2>
      <table class="mt-4 w-full border-collapse tabular-nums">
        <thead>
          <tr class="border-b border-default align-bottom text-[15px] text-muted">
            <th
              scope="col"
              class="py-2 text-start font-medium"
            >
              {{ $t('calc.points.factor') }}
            </th>
            <td
              class="hidden w-2/5 px-6 py-2 lg:table-cell"
              aria-hidden="true"
            >
              {{ $t('calc.points.moves') }}
            </td>
            <th
              v-for="{ version } in tests"
              :key="version.id"
              scope="col"
              class="w-28 py-2 ps-3 text-end font-medium sm:w-44"
            >
              {{ $t(`australia.short.${version.id}`) }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in rows"
            :key="row.id"
            class="border-b border-default"
          >
            <th
              scope="row"
              class="py-3 text-start font-medium"
            >
              {{ $t(`australia.factor.${row.id}`) }}
              <template
                v-for="(factor, index) in row.factors"
                :key="index"
              >
                <span
                  v-if="factor && factor.cap !== null && factor.raw > factor.points"
                  class="block text-sm font-normal text-muted"
                >{{ $t('calc.points.cap', { raw: factor.raw, cap: factor.cap }) }}</span>
                <span
                  v-for="unknown in factor?.unresolved"
                  :key="unknown.id"
                  class="block text-sm font-normal text-muted"
                >{{ $t(`australia.unresolved.${unknown.id}`) }}</span>
              </template>
            </th>
            <td
              class="hidden px-6 lg:table-cell"
              aria-hidden="true"
            >
              <div class="relative h-5 before:absolute before:inset-x-0 before:top-1/2 before:border-t before:border-default">
                <template
                  v-for="(factor, index) in row.factors"
                  :key="index"
                >
                  <span
                    v-if="factor"
                    class="absolute top-1/2 size-3.5 -translate-y-1/2 rounded-full border-2 border-warm transition-[inset-inline-start] duration-300"
                    :class="index ? 'bg-warm' : 'bg-default'"
                    :style="{ insetInlineStart: at(factor.points) }"
                  />
                </template>
              </div>
            </td>
            <td
              v-for="(factor, index) in row.factors"
              :key="index"
              class="py-3 ps-3 text-end"
              :class="{ 'text-[15px] text-warm': factor?.unresolved.length, 'text-[15px] text-muted': !factor }"
            >
              {{ factor ? factorText(factor) : $t('calc.points.none') }}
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
            <td
              class="hidden lg:table-cell"
              aria-hidden="true"
            />
            <td
              v-for="{ version, assessment } in tests"
              :key="version.id"
              class="py-3 ps-3 text-end"
            >
              {{ assessment.score.guaranteed }}
            </td>
          </tr>
        </tfoot>
      </table>
      <dl class="mt-3 space-y-3 text-muted">
        <div
          v-for="{ version } in tests"
          :key="version.id"
        >
          <dt class="text-[15px] font-semibold text-default">
            {{ $t(`australia.version.${version.id}`) }}
          </dt>
          <dd><SourceNote :value="version" /></dd>
          <dd v-if="version.passMark.value !== null">
            {{ $t('calc.passMark') }}: {{ version.passMark.value }}. <SourceNote :value="version.passMark" />
          </dd>
        </div>
      </dl>
      <ExternalLink
        :href="reportUrl"
        class="mt-2 inline-flex min-h-11 items-center underline underline-offset-4"
      >
        {{ $t('calc.points.report') }}
      </ExternalLink>
    </section>

    <div class="mt-12 grid gap-x-16 gap-y-12 lg:grid-cols-2">
      <section>
        <h2 class="text-2xl font-semibold">
          {{ $t('calc.checks') }}
        </h2>
        <p class="mt-1 text-muted">
          {{ $t(`australia.overall.${checked.outcome}`) }}
        </p>
        <CheckList
          class="mt-3"
          :checks="checks"
        />
      </section>

      <section>
        <h2 class="text-2xl font-semibold">
          {{ $t('calc.assumptions') }}
        </h2>
        <ul class="mt-1 list-disc space-y-1 ps-5 text-[15px] text-muted">
          <li
            v-for="item in checked.assumptions"
            :key="item.id"
          >
            {{ $t(`australia.assumption.${item.id}`, { date: day(String(item.params?.date ?? today)) }) }}
          </li>
        </ul>
        <template
          v-for="{ version, assessment } in tests"
          :key="version.id"
        >
          <p
            v-for="item in assessment.ageChanges.items"
            :key="item.affects"
            :data-not-sent="item.date !== null ? 'birth' : undefined"
            class="mt-3 text-[15px] text-muted"
          >
            <b class="font-semibold text-default">{{ $t(`australia.short.${version.id}`) }}:</b>
            {{ item.affects === 'eligibility'
              ? $t(item.date ? 'calc.age.limitOn' : 'calc.age.limit', { age: item.age, date: item.date ? day(item.date) : '' })
              : $t(item.date ? 'calc.age.scoreOn' : 'calc.age.score', { age: item.age, delta: signed(item.delta ?? 0), date: item.date ? day(item.date) : '' }) }}
          </p>
        </template>
      </section>
    </div>

    <section
      v-if="trials"
      class="mt-12"
    >
      <h2 class="text-2xl font-semibold">
        {{ $t('australia.trial.title') }}
      </h2>
      <p class="mt-1 max-w-[68ch] text-muted">
        {{ $t('australia.trial.text') }}
      </p>
      <div class="mt-4 flex flex-wrap items-center gap-x-8 gap-y-3">
        <label v-if="trials.open.includes('state_group')">
          <span class="block text-[15px]">{{ $t('australia.trial.group') }}</span>
          <select
            class="field mt-1"
            :value="trial.stateGroup ?? 0"
            @change="trial = { ...trial, stateGroup: Number(($event.target as HTMLSelectElement).value) || undefined }"
          >
            <option
              v-for="group in [0, 1, 2, 3, 4, 5]"
              :key="group"
              :value="group"
            >{{ group ? $t('australia.trial.groupName', { group }) : $t('australia.trial.none') }}</option>
          </select>
        </label>
        <TickField
          v-if="trials.open.includes('priority_skills')"
          :model-value="trial.prioritySkills ?? false"
          :label="$t('australia.trial.priority')"
          @update:model-value="trial = { ...trial, prioritySkills: $event }"
        />
        <p
          role="status"
          class="text-lg font-semibold"
        >
          {{ trials.result === null ? $t('australia.trial.empty') : $t('australia.trial.result', { score: trials.result }) }}
        </p>
      </div>
    </section>

    <div class="mt-12 grid gap-x-10 gap-y-7 border-t border-default pt-8 md:grid-cols-3">
      <section
        v-for="note in ['australia.invitation', 'australia.mark', 'scam'] as const"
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
