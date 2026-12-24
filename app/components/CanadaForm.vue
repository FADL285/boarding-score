<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import { canadaOptions, canadaRules } from '~~/lib/canada'
import type { CanadaAnswers } from '~~/lib/canada'

const props = defineProps<{ answers: CanadaAnswers, today: string }>()
const emit = defineEmits<{ change: [patch: Partial<CanadaAnswers>] }>()
/** Taking over the page resets any choice made earlier, so the controls wait until they can keep one. */
const ready = useMounted()
const { t } = useI18n()
const { years } = useFormats()

const field = <K extends keyof CanadaAnswers>(key: K) => computed({
  get: () => props.answers[key],
  set: value => emit('change', { [key]: value } as Partial<CanadaAnswers>)
})
const options = <T extends string>(group: string, values: readonly T[]) => values.map(value => ({ value, label: t(`canada.${group}.${value}`) }))

const spouse = field('spouse')
const age = field('age')
const birthDate = field('birthDate')
const education = field('education')
const assessed = field('assessed')
const language = field('language')
const first = field('first')
const secondTested = field('secondTested')
const second = field('second')
const foreignYears = field('foreignYears')
const continuousYear = field('continuousYear')
const canadianYears = field('canadianYears')
const canadianTeer = field('canadianTeer')
const canadianRecent = field('canadianRecent')
const highWageWork = field('highWageWork')
const jobOffer = field('jobOffer')
const tradeWork = field('tradeWork')
const tradeOffer = field('tradeOffer')
const certificate = field('certificate')
const canadianStudy = field('canadianStudy')
const spouseEducation = field('spouseEducation')
const spouseLanguage = field('spouseLanguage')
const spouseCanadianYears = field('spouseCanadianYears')
const spouseStudy = field('spouseStudy')
const familySize = field('familySize')
const canWorkInCanada = field('canWorkInCanada')

const known = computed(() => canadaOptions.known.map(value => ({ value, label: t(`calc.known.${value}`) })))
const other = computed(() => props.answers.language === 'english' ? 'french' : 'english')

function setSavings(event: Event): void {
  const amount = Math.round(Number((event.target as HTMLInputElement).value))
  emit('change', { savings: Math.min(Math.max(amount || 0, 0), 10_000_000) })
}
</script>

<template>
  <form
    :inert="!ready"
    @submit.prevent
  >
    <ChoiceField
      v-model="spouse"
      :legend="$t('canada.q.spouse')"
      :options="options('spouse', canadaOptions.spouse)"
    />

    <div class="border-b border-default py-4">
      <RangeField
        v-if="!answers.birthDate"
        v-model="age"
        :label="$t('canada.q.age')"
        :min="17"
        :max="60"
        :text="years"
      />
      <BirthDateField
        v-model="birthDate"
        :today="today"
      />
    </div>

    <ChoiceField
      v-model="education"
      :legend="$t('canada.q.education')"
      :options="options('education', canadaOptions.education)"
    />
    <ChoiceField
      v-if="answers.education !== 'none'"
      v-model="assessed"
      :legend="$t('canada.q.assessed')"
      :note="$t('canada.q.assessedNote')"
      :options="options('assessed', canadaOptions.assessed)"
    />

    <ChoiceField
      v-model="language"
      :legend="$t('canada.q.language')"
      :note="$t('canada.q.languageNote')"
      :options="options('language', canadaOptions.language)"
    />
    <LevelsField
      v-model="first"
      :legend="$t(`canada.q.levels_${answers.language}`)"
      :note="answers.language === 'english' ? $t('canada.q.levelsNote') : undefined"
      :language="answers.language"
    />
    <div class="border-b border-default py-3">
      <TickField
        v-model="secondTested"
        :label="$t(`canada.q.tested_${other}`)"
      />
    </div>
    <LevelsField
      v-if="answers.secondTested"
      v-model="second"
      :legend="$t(`canada.q.levels_${other}`)"
      :language="other"
    />

    <div class="space-y-3 border-b border-default py-4">
      <RangeField
        v-model="foreignYears"
        :label="$t('canada.q.foreignYears')"
        :min="0"
        :max="10"
        :text="years"
      />
      <RangeField
        v-model="canadianYears"
        :label="$t('canada.q.canadianYears')"
        :min="0"
        :max="10"
        :text="years"
      />
      <p class="text-[15px] text-muted">
        {{ $t('canada.q.workNote') }}
      </p>
    </div>
    <ChoiceField
      v-if="answers.foreignYears + answers.canadianYears"
      v-model="continuousYear"
      :legend="$t('canada.q.continuousYear')"
      :options="known"
    />
    <template v-if="answers.canadianYears">
      <ChoiceField
        v-model="canadianTeer"
        :legend="$t('canada.q.canadianTeer')"
        :note="$t('canada.q.canadianTeerNote')"
        :options="options('teer', canadaOptions.canadianTeer)"
      />
      <ChoiceField
        v-model="canadianRecent"
        :legend="$t('canada.q.canadianRecent')"
        :note="$t('canada.q.canadianRecentNote')"
        :options="known"
      />
      <ChoiceField
        v-model="highWageWork"
        :legend="$t('canada.q.highWageWork')"
        :options="options('wage', canadaOptions.highWageWork)"
      />
    </template>
    <ChoiceField
      v-model="jobOffer"
      :legend="$t('canada.q.jobOffer')"
      :note="$t('canada.q.jobOfferNote')"
      :options="options('offer', canadaOptions.jobOffer)"
    />
    <p class="border-b border-default py-3 text-[15px] text-muted">
      {{ $t('canada.q.wageNote') }}
      <SourceNote :value="{ ...canadaRules.crs, sources: ['ca_high_wage'] }" />
    </p>

    <ChoiceField
      v-model="tradeWork"
      :legend="$t('canada.q.tradeWork')"
      :note="$t('canada.q.tradeWorkNote')"
      :options="known"
    />
    <ChoiceField
      v-if="answers.tradeWork !== 'no' && answers.jobOffer !== 'none'"
      v-model="tradeOffer"
      :legend="$t('canada.q.tradeOffer')"
      :options="known"
    />

    <ChoiceField
      v-model="canadianStudy"
      :legend="$t('canada.q.canadianStudy')"
      :note="$t('canada.q.canadianStudyNote')"
      :options="options('study', canadaOptions.canadianStudy)"
    />

    <fieldset class="border-b border-default py-4">
      <legend class="float-start w-full font-semibold">
        {{ $t('canada.q.extras') }}
      </legend>
      <div class="clear-both pt-2">
        <TickField
          v-model="certificate"
          :label="$t('canada.extras.certificate')"
        />
        <TickField
          v-for="key in ['nomination', 'sibling', 'relatives'] as const"
          :key="key"
          :model-value="answers[key]"
          :label="$t(`canada.extras.${key}`)"
          @update:model-value="emit('change', { [key]: $event })"
        />
      </div>
    </fieldset>

    <template v-if="answers.spouse === 'accompanying'">
      <ChoiceField
        v-model="spouseEducation"
        :legend="$t('canada.q.spouseEducation')"
        :options="options('education', canadaOptions.spouseEducation)"
      />
      <LevelsField
        v-model="spouseLanguage"
        :legend="$t('canada.q.spouseLanguage')"
        :note="$t('canada.q.spouseLanguageNote')"
        language="english"
      />
      <div class="space-y-3 border-b border-default py-4">
        <RangeField
          v-model="spouseCanadianYears"
          :label="$t('canada.q.spouseCanadianYears')"
          :min="0"
          :max="10"
          :text="years"
        />
        <TickField
          v-model="spouseStudy"
          :label="$t('canada.q.spouseStudy')"
        />
        <TickField
          v-for="key in ['spouseSibling', 'spouseRelatives'] as const"
          :key="key"
          :model-value="answers[key]"
          :label="$t(`canada.extras.${key}`)"
          @update:model-value="emit('change', { [key]: $event })"
        />
      </div>
    </template>

    <div class="space-y-3 border-b border-default py-4">
      <RangeField
        v-model="familySize"
        :label="$t('canada.q.familySize')"
        :min="1"
        :max="12"
        :text="String"
      />
      <p class="text-[15px] text-muted">
        {{ $t('canada.q.familyNote') }}
      </p>
      <label class="block">
        <span class="block font-semibold">{{ $t('canada.q.savings') }}</span>
        <input
          type="number"
          inputmode="numeric"
          min="0"
          max="10000000"
          class="field mt-1 w-48"
          :value="answers.savings || ''"
          @change="setSavings"
        >
      </label>
      <TickField
        v-model="canWorkInCanada"
        :label="$t('canada.q.canWorkInCanada')"
      />
    </div>

    <ChoiceField
      v-for="key in ['outsideQuebec', 'resultsValid', 'admissible'] as const"
      :key="key"
      :model-value="answers[key]"
      :legend="$t(`canada.q.${key}`)"
      :note="$t(`canada.q.${key}Note`)"
      :options="known"
      @update:model-value="emit('change', { [key]: $event })"
    />
  </form>
</template>
