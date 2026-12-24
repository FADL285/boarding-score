<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import { germanyOptions, germanyRules } from '~~/lib/germany'
import type { GermanyAnswers } from '~~/lib/germany'

const props = defineProps<{ answers: GermanyAnswers, today: string }>()
const emit = defineEmits<{ change: [patch: Partial<GermanyAnswers>] }>()
/** Taking over the page resets any choice made earlier, so the controls wait until they can keep one. */
const ready = useMounted()
const { t } = useI18n()
const { years } = useFormats()

const field = <K extends keyof GermanyAnswers>(key: K) => computed({
  get: () => props.answers[key],
  set: value => emit('change', { [key]: value } as Partial<GermanyAnswers>)
})
const options = <T extends string>(group: string, values: readonly T[]) => values.map(value => ({ value, label: t(`germany.${group}.${value}`) }))

const qualification = field('qualification')
const age = field('age')
const birthDate = field('birthDate')
const german = field('german')
const english = field('english')
const experience = field('experience')
const shortage = field('shortage')
const stay = field('stay')
const spouse = field('spouse')
const livingCosts = field('livingCosts')
const location = field('location')

const known = computed(() => germanyOptions.known.map(value => ({ value, label: t(`calc.known.${value}`) })))
</script>

<template>
  <form
    :inert="!ready"
    @submit.prevent
  >
    <ChoiceField
      v-model="qualification"
      :legend="$t('germany.q.qualification')"
      :note="$t('germany.q.qualificationNote')"
      :options="options('qualification', germanyOptions.qualification)"
    />

    <template v-if="answers.qualification !== 'recognised'">
      <div class="border-b border-default py-4">
        <RangeField
          v-if="!answers.birthDate"
          v-model="age"
          :label="$t('germany.q.age')"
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
        v-model="german"
        :legend="$t('germany.q.german')"
        :options="options('german', germanyOptions.german)"
      />
      <ChoiceField
        v-model="english"
        :legend="$t('germany.q.english')"
        :options="options('english', germanyOptions.english)"
      />
      <ChoiceField
        v-model="experience"
        :legend="$t('germany.q.experience')"
        :note="$t('germany.q.experienceNote')"
        :options="options('experience', germanyOptions.experience)"
      />
      <ChoiceField
        v-model="shortage"
        :legend="$t('germany.q.shortage')"
        :note="$t('germany.q.shortageNote')"
        :options="known"
      />
      <p class="border-b border-default py-3 text-muted">
        <SourceNote :value="{ ...germanyRules, sources: ['de_18g'] }" />
      </p>
      <fieldset class="border-b border-default py-4">
        <legend class="float-start w-full font-semibold">
          {{ $t('germany.q.extras') }}
        </legend>
        <div class="clear-both pt-2">
          <TickField
            v-model="stay"
            :label="$t('germany.extras.stay')"
          />
          <TickField
            v-model="spouse"
            :label="$t('germany.extras.spouse')"
          />
        </div>
      </fieldset>
    </template>

    <ChoiceField
      v-model="livingCosts"
      :legend="$t('germany.q.livingCosts')"
      :note="$t('germany.q.livingCostsNote')"
      :options="known"
    />
    <ChoiceField
      v-model="location"
      :legend="$t('germany.q.location')"
      :options="options('location', germanyOptions.location)"
    />
  </form>
</template>
