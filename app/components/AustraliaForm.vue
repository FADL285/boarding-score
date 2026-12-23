<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import { australiaOptions, australiaRules } from '~~/lib/australia'
import type { AustraliaAnswers } from '~~/lib/australia'

const props = defineProps<{ answers: AustraliaAnswers, today: string }>()
const emit = defineEmits<{ change: [patch: Partial<AustraliaAnswers>] }>()
/** Taking over the page resets any choice made earlier, so the controls wait until they can keep one. */
const ready = useMounted()
const { t } = useI18n()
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
const birthDate = field('birthDate')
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
</script>

<template>
  <form
    :inert="!ready"
    @submit.prevent
  >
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
      <BirthDateField
        v-model="birthDate"
        :today="today"
      />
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
