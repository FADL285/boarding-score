<script setup lang="ts">
import { australiaOptions, australiaRules } from '~~/lib/australia'
import type { AustraliaAnswers } from '~~/lib/australia'
import { ageOn, isDate } from '~~/lib/core'

const props = defineProps<{ answers: AustraliaAnswers, today: string }>()
const emit = defineEmits<{ change: [patch: Partial<AustraliaAnswers>] }>()
const { t, locale } = useI18n()
const { years } = useFormats()

const field = <K extends keyof AustraliaAnswers>(key: K) => computed({
  get: () => props.answers[key],
  set: value => emit('change', { [key]: value } as Partial<AustraliaAnswers>)
})
const inYears = (key: 'overseasMonths' | 'australianMonths' | 'level1Months' | 'level2Months') => computed({
  get: () => Math.floor(props.answers[key] / 12),
  set: value => emit('change', { [key]: value * 12 })
})
const options = <T extends string>(group: string, values: readonly T[]) => values.map(value => ({ value, label: t(`australia.${group}.${value}`) }))

const visa = field('visa')
const age = field('age')
const english = field('english')
const skillLevel = field('skillLevel')
const education = field('education')
const partner = field('partner')
const partnerUnder45 = field('partnerUnder45')
const partnerSkilled = field('partnerSkilled')
const partnerEnglish = field('partnerEnglish')
const partnerEducation = field('partnerEducation')
const occupation = field('occupation')
const skillsAssessment = field('skillsAssessment')
const nomination = field('nomination')
const overseas = inYears('overseasMonths')
const australian = inYears('australianMonths')
const level1 = inYears('level1Months')
const level2 = inYears('level2Months')

const englishOptions = computed(() => australiaOptions.english.map(value => ({
  value,
  label: t(`australia.english.${value}`),
  note: value === 'below' ? undefined : t('australia.ielts', { score: australiaRules.ielts[value] })
})))
const known = computed(() => options('known', australiaOptions.known))

const extras = ['australianStudy', 'regionalStudy', 'specialistEducation', 'professionalYear', 'communityLanguage'] as const
const shownExtras = computed(() => extras.filter(key => key !== 'regionalStudy' || props.answers.australianStudy))

const birthError = ref(false)
function setBirthDate(event: Event): void {
  const { value } = event.target as HTMLInputElement
  const valid = isDate(value) && value < props.today && ageOn(value, props.today) < 100
  birthError.value = value !== '' && !valid
  emit('change', { birthDate: valid ? value : null })
}
</script>

<template>
  <form @submit.prevent>
    <ChoiceField
      v-model="visa"
      :legend="$t('australia.q.visa')"
      :options="options('visa', australiaOptions.visa)"
    />

    <div class="border-b border-default py-4">
      <RangeField
        v-if="!answers.birthDate"
        v-model="age"
        :label="$t('australia.q.age')"
        :min="18"
        :max="50"
        :text="years"
      />
      <details
        :open="Boolean(answers.birthDate)"
        class="text-[15px]"
      >
        <summary class="min-h-11 cursor-pointer py-2">
          {{ $t('australia.q.birthDate') }}
        </summary>
        <label
          for="birth-date"
          class="block font-semibold"
        >{{ $t('australia.q.birthLabel') }}</label>
        <input
          id="birth-date"
          type="date"
          class="field mt-1"
          :lang="locale"
          :value="answers.birthDate"
          :max="today"
          :aria-invalid="birthError"
          aria-describedby="birth-note"
          @change="setBirthDate"
        >
        <p
          id="birth-note"
          class="pt-2 text-muted"
        >
          <strong
            v-if="birthError"
            class="block text-warm"
          >{{ $t('australia.q.birthError') }}</strong>
          {{ $t('australia.q.birthNote') }}
        </p>
      </details>
    </div>

    <ChoiceField
      v-model="english"
      :legend="$t('australia.q.english')"
      :note="$t('australia.q.englishNote')"
      :options="englishOptions"
    />

    <div class="space-y-3 border-b border-default py-4">
      <RangeField
        v-model="overseas"
        :label="$t('australia.q.overseas')"
        :min="0"
        :max="10"
        :text="years"
      />
      <RangeField
        v-model="australian"
        :label="$t('australia.q.australian')"
        :min="0"
        :max="10"
        :text="years"
      />
      <p class="text-[15px] text-muted">
        {{ $t('australia.q.workNote') }}
      </p>
    </div>

    <ChoiceField
      v-model="skillLevel"
      :legend="$t('australia.q.skillLevel')"
      :note="$t('australia.q.skillNote')"
      :options="options('skillLevel', australiaOptions.skillLevel)"
    />
    <div
      v-if="answers.skillLevel === 'mixed'"
      class="space-y-3 border-b border-default py-4"
    >
      <RangeField
        v-model="level1"
        :label="$t('australia.q.level1')"
        :min="0"
        :max="10"
        :text="years"
      />
      <RangeField
        v-model="level2"
        :label="$t('australia.q.level2')"
        :min="0"
        :max="10"
        :text="years"
      />
    </div>

    <ChoiceField
      v-model="education"
      :legend="$t('australia.q.education')"
      :note="$t('australia.q.educationNote')"
      :options="options('education', australiaOptions.education)"
    />

    <fieldset class="border-b border-default py-4">
      <legend class="float-start w-full font-semibold">
        {{ $t('australia.q.extras') }}
      </legend>
      <div class="clear-both pt-2">
        <TickField
          v-for="key in shownExtras"
          :key="key"
          :model-value="answers[key]"
          :label="$t(`australia.extras.${key}`)"
          @update:model-value="emit('change', { [key]: $event })"
        />
      </div>
    </fieldset>

    <ChoiceField
      v-model="partner"
      :legend="$t('australia.q.partner')"
      :options="options('partner', australiaOptions.partner)"
    />
    <template v-if="answers.partner === 'applying'">
      <div class="border-b border-default py-3">
        <TickField
          v-model="partnerUnder45"
          :label="$t('australia.q.partnerUnder45')"
        />
        <TickField
          v-model="partnerSkilled"
          :label="$t('australia.q.partnerSkilled')"
        />
      </div>
      <ChoiceField
        v-model="partnerEnglish"
        :legend="$t('australia.q.partnerEnglish')"
        :options="englishOptions"
      />
      <ChoiceField
        v-model="partnerEducation"
        :legend="$t('australia.q.partnerEducation')"
        :options="options('partnerEducation', australiaOptions.partnerEducation)"
      />
    </template>

    <ChoiceField
      v-model="occupation"
      :legend="$t('australia.q.occupation')"
      :options="known"
    />
    <ChoiceField
      v-model="skillsAssessment"
      :legend="$t('australia.q.skillsAssessment')"
      :options="known"
    />
    <ChoiceField
      v-if="answers.visa !== '189'"
      v-model="nomination"
      :legend="$t(`australia.q.nomination_${answers.visa}`)"
      :note="answers.visa === '491' ? $t('australia.q.nominationNote491') : undefined"
      :options="known"
    />
  </form>
</template>
