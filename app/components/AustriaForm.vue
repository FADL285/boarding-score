<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import { austriaOptions } from '~~/lib/austria'
import type { AustriaAnswers } from '~~/lib/austria'

const props = defineProps<{ answers: AustriaAnswers, today: string }>()
const emit = defineEmits<{ change: [patch: Partial<AustriaAnswers>] }>()
/** Taking over the page resets any choice made earlier, so the controls wait until they can keep one. */
const ready = useMounted()
const { t } = useI18n()
const { years } = useFormats()

const field = <K extends keyof AustriaAnswers>(key: K) => computed({
  get: () => props.answers[key],
  set: value => emit('change', { [key]: value } as Partial<AustriaAnswers>)
})
const options = <T extends string>(group: string, values: readonly T[]) => values.map(value => ({ value, label: t(`austria.${group}.${value}`) }))

const route = field('route')
const age = field('age')
const birthDate = field('birthDate')
const degree = field('degree')
const salary = field('salary')
const halfYears = field('halfYears')
const workInAustria = field('workInAustria')
const language = field('language')
const studies = field('studies')

const known = computed(() => austriaOptions.known.map(value => ({ value, label: t(`calc.known.${value}`) })))
const conditions = computed(() => props.answers.route === 'card' ? ['offer', 'pay', 'general'] as const : ['accommodation', 'insurance', 'livingCosts'] as const)
</script>

<template>
  <form
    :inert="!ready"
    @submit.prevent
  >
    <ChoiceField
      v-model="route"
      :legend="$t('austria.q.route')"
      :note="$t('austria.q.routeNote')"
      :options="options('route', austriaOptions.route)"
    />

    <div class="border-b border-default py-4">
      <RangeField
        v-if="!answers.birthDate"
        v-model="age"
        :label="$t('austria.q.age')"
        :min="18"
        :max="60"
        :text="years"
      />
      <BirthDateField
        v-model="birthDate"
        :today="today"
      />
    </div>

    <ChoiceField
      v-model="degree"
      :legend="$t('austria.q.degree')"
      :note="$t('austria.q.degreeNote')"
      :options="options('degree', austriaOptions.degree)"
    />
    <ChoiceField
      v-model="salary"
      :legend="$t('austria.q.salary')"
      :note="$t('austria.q.salaryNote')"
      :options="options('salary', austriaOptions.salary)"
    />
    <fieldset class="border-b border-default py-4">
      <legend class="float-start w-full font-semibold">
        {{ $t('austria.q.extras') }}
      </legend>
      <div class="clear-both pt-2">
        <TickField
          v-for="key in ['research', 'awards'] as const"
          :key="key"
          :model-value="answers[key]"
          :label="$t(`austria.extras.${key}`)"
          @update:model-value="emit('change', { [key]: $event })"
        />
      </div>
    </fieldset>

    <div class="space-y-3 border-b border-default py-4">
      <RangeField
        v-model="halfYears"
        :label="$t('austria.q.halfYears')"
        :min="0"
        :max="40"
        :text="value => years(value / 2)"
      />
      <p class="text-[15px] text-muted">
        {{ $t('austria.q.workNote') }}
      </p>
      <TickField
        v-model="workInAustria"
        :label="$t('austria.q.workInAustria')"
      />
    </div>

    <ChoiceField
      v-model="language"
      :legend="$t('austria.q.language')"
      :note="$t('austria.q.languageNote')"
      :options="options('language', austriaOptions.language)"
    />
    <fieldset class="border-b border-default py-4">
      <legend class="float-start w-full font-semibold">
        {{ $t('austria.q.otherLanguages') }}
      </legend>
      <div class="clear-both pt-2">
        <TickField
          v-for="key in ['french', 'spanish', 'bosnian'] as const"
          :key="key"
          :model-value="answers[key]"
          :label="$t(`austria.extras.${key}`)"
          @update:model-value="emit('change', { [key]: $event })"
        />
      </div>
    </fieldset>

    <ChoiceField
      v-model="studies"
      :legend="$t('austria.q.studies')"
      :options="options('studies', austriaOptions.studies)"
    />

    <ChoiceField
      v-for="key in conditions"
      :key="key"
      :model-value="answers[key]"
      :legend="$t(`austria.q.${key}`)"
      :note="$t(`austria.q.${key}Note`)"
      :options="known"
      @update:model-value="emit('change', { [key]: $event })"
    />
  </form>
</template>
