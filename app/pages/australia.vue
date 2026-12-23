<script setup lang="ts">
import { refDebounced, useElementVisibility } from '@vueuse/core'
import type { AustraliaAnswers } from '~~/lib/australia'
import type { Factor } from '~~/lib/types'

const { t } = useI18n()
const { years, day, signed } = useFormats()
const { today, saved, answers, invite, trial, trials, invited, tests, change, changeInvite, clear } = useAustralia()

useSeoMeta({ title: () => t('australia.title'), description: () => t('australia.lead') })

const first = computed(() => tests.value[0]!)
const checked = computed(() => invited.value?.assessment ?? first.value.assessment)
const checks = computed(() => 'checks' in checked.value.eligibility ? checked.value.eligibility.checks.filter(check => 'reason' in check) : [])

const ticket = useTemplateRef('ticket')
const ticketVisible = useElementVisibility(ticket, { initialValue: true })

const spoken = computed(() => tests.value.map(({ version, assessment }) => `${t(`australia.version.${version.id}`)}: ${assessment.score.guaranteed}`).join('. '))
const announced = refDebounced(spoken, 700)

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
  return [...merged.values()].sort((a, b) => Math.max(...b.deltas) - Math.max(...a.deltas))
})
const allRaises = ref(false)
const shownRaises = computed(() => allRaises.value ? raises.value : raises.value.slice(0, 5))
const raiseText = (row: { change: string, params: Record<string, string | number> }) =>
  t(`australia.change.${row.change}`, typeof row.params.years === 'number' ? { years: years(row.params.years) } : {})

const before = ref<AustraliaAnswers | null>(null)
function tryChange(patch: Partial<AustraliaAnswers>): void {
  before.value = answers.value
  change(patch)
}
function edit(patch: Partial<AustraliaAnswers>): void {
  before.value = null
  change(patch)
}
function undo(): void {
  if (before.value) change(before.value)
  before.value = null
}
function remove(): void {
  before.value = null
  clear()
}

const reasonText = (reason: { id: string, params?: Record<string, string | number> }) =>
  t(`australia.check.${reason.id}`, { ...reason.params, ...(typeof reason.params?.date === 'string' ? { date: day(reason.params.date) } : {}) })
const reportUrl = computed(() => `https://github.com/FADL285/boarding-score/issues/new?title=${encodeURIComponent(`Wrong number: Australia, ${tests.value.map(test => test.version.id).join(', ')}`)}&body=${encodeURIComponent(`Rule and source: ${tests.value.map(test => `${test.version.id} (${test.version.sources.join(', ')})`).join('; ')}\n\nWhich number is wrong, and what does the official page say?\n`)}`)
</script>

<template>
  <div class="pb-14 lg:pb-0">
    <div class="grid gap-x-16 gap-y-7 lg:grid-cols-[1fr_1.12fr] lg:grid-rows-[auto_1fr]">
      <div>
        <h1 class="text-3xl leading-tight font-semibold sm:text-4xl rtl:leading-snug">
          {{ $t('australia.title') }}
        </h1>
        <p class="mt-3 max-w-[58ch] text-lg text-muted">
          {{ $t('australia.lead') }}
        </p>
        <div class="mt-3 flex min-h-11 flex-wrap items-center gap-x-4 text-[15px]">
          <span>{{ saved ? $t('calc.saved') : $t('calc.sample') }}</span>
          <button
            v-if="saved"
            type="button"
            class="min-h-11 cursor-pointer underline underline-offset-4"
            @click="remove"
          >
            {{ $t('calc.delete') }}
          </button>
        </div>
      </div>

      <div class="order-3">
        <AustraliaForm
          :answers="answers"
          :today="today"
          @change="edit"
        />
        <details
          class="py-4"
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
          <section
            ref="ticket"
            class="ticket order-2"
            :aria-label="$t('calc.score')"
          >
            <div class="flex items-center justify-between gap-4">
              <p class="font-semibold">
                <span class="block text-sm font-normal text-paper-dim">{{ $t('calc.from') }}</span>
                {{ $t('calc.answers') }}
              </p>
              <UIcon
                name="i-lucide-plane"
                class="size-7 rotate-45 text-accent-mark rtl:-rotate-135"
              />
              <p class="text-end font-semibold">
                <span class="block text-sm font-normal text-paper-dim">{{ $t('calc.to') }}</span>
                {{ $t('routes.australia.name') }} {{ answers.visa }}
              </p>
            </div>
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
            <BarcodeLines
              class="mt-5"
              :groups="first.assessment.score.factors.map(factor => factor.points)"
              :mark="first.version.passMark.value"
            />
            <p class="mt-2 text-sm text-paper-dim">
              {{ first.version.passMark.value === null ? $t('calc.barcodePlain') : $t('calc.barcode', { mark: first.version.passMark.value }) }}
            </p>
            <p class="ticket-stub flex items-center text-sm leading-snug">
              {{ $t('calc.stub') }}
            </p>
          </section>

          <section class="order-4 lg:mt-8">
            <h2 class="text-2xl font-semibold">
              {{ $t('calc.raise.title') }}
            </h2>
            <p class="mt-1 text-muted">
              {{ raises.length ? $t('calc.raise.text') : $t('calc.raise.none') }}
            </p>
            <button
              v-if="before"
              type="button"
              class="chip mt-3 font-semibold"
              @click="undo"
            >
              {{ $t('calc.raise.undo') }}
            </button>
            <ul class="mt-3">
              <li
                v-for="row in shownRaises"
                :key="row.change"
                class="border-b border-default"
              >
                <button
                  type="button"
                  class="flex min-h-12 w-full cursor-pointer flex-wrap items-center justify-between gap-x-4 py-2.5 text-start hover:bg-elevated"
                  @click="tryChange(row.patch)"
                >
                  <span>{{ raiseText(row) }}</span>
                  <span class="flex flex-wrap gap-x-4 text-[15px] text-muted">
                    <span
                      v-for="({ version }, index) in tests"
                      :key="version.id"
                    >{{ $t(`australia.short.${version.id}`) }} <b class="text-warm">{{ signed(row.deltas[index]!) }}</b></span>
                  </span>
                </button>
              </li>
            </ul>
            <button
              v-if="raises.length > shownRaises.length"
              type="button"
              class="mt-1 min-h-11 cursor-pointer underline underline-offset-4"
              @click="allRaises = true"
            >
              {{ $t('calc.raise.all', { count: raises.length }) }}
            </button>
          </section>
        </div>
      </div>
    </div>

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
      <a
        :href="reportUrl"
        class="mt-2 inline-flex min-h-11 items-center underline underline-offset-4"
      >{{ $t('calc.points.report') }}</a>
    </section>

    <div class="mt-12 grid gap-x-16 gap-y-12 lg:grid-cols-2">
      <section>
        <h2 class="text-2xl font-semibold">
          {{ $t('calc.checks') }}
        </h2>
        <p class="mt-1 text-muted">
          {{ $t(`australia.overall.${checked.outcome}`) }}
        </p>
        <ul class="mt-3">
          <li
            v-for="check in checks"
            :key="check.id"
            class="flex items-start gap-3 border-b border-default py-3"
          >
            <UIcon
              :name="check.outcome === 'met' ? 'i-lucide-check' : check.outcome === 'not_met' ? 'i-lucide-x' : 'i-lucide-circle-help'"
              class="mt-1 size-5 shrink-0"
              :class="{ 'text-warm': check.outcome === 'not_met' }"
            />
            <p>
              <span class="block text-sm text-muted">{{ $t(`outcome.${check.outcome}`) }}</span>
              {{ reasonText(check.reason) }}
            </p>
          </li>
        </ul>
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

    <p
      class="sr-only"
      aria-live="polite"
    >
      {{ announced }}
    </p>
    <div
      v-show="!ticketVisible"
      data-score-bar
      class="fixed inset-x-0 bottom-0 z-10 flex justify-around gap-4 border-t border-paper-line bg-paper px-5 py-2.5 text-paper-text"
      aria-hidden="true"
    >
      <span
        v-for="{ version, assessment } in tests"
        :key="version.id"
      >{{ $t(`australia.short.${version.id}`) }} <b class="text-xl">{{ assessment.score.guaranteed }}</b></span>
    </div>
  </div>
</template>
