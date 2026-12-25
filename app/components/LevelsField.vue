<script setup lang="ts">
import { canadaRules } from '~~/lib/canada'
import type { Abilities } from '~~/lib/canada'

const props = defineProps<{ legend: string, note?: string, language: 'english' | 'french' }>()
const model = defineModel<Abilities>({ required: true })
const { t } = useI18n()
const id = useId()

const abilities = ['speaking', 'listening', 'reading', 'writing'] as const
const scale = computed(() => props.language === 'french' ? 'NCLC' : 'CLB')

function label(level: number, ability: number): string {
  if (level < 4) return t('canada.level.below', { scale: scale.value })
  const name = `${scale.value} ${level}${level === 10 ? '+' : ''}`
  const ielts = canadaRules.ielts.levels.find(row => row.clb === level)?.scores[ability]
  return props.language === 'english' && ielts ? t('canada.level.ielts', { name, ielts }) : name
}
function set(index: number, event: Event): void {
  const level = Number((event.target as HTMLSelectElement).value)
  model.value = model.value.map((value, at) => at === index ? level : value) as Abilities
}
</script>

<template>
  <fieldset
    class="border-b border-default py-4"
    :aria-describedby="note ? `${id}-note` : undefined"
  >
    <legend class="float-start w-full font-semibold">
      {{ legend }}
    </legend>
    <p
      v-if="note"
      :id="`${id}-note`"
      class="clear-both pt-1 text-[15px] text-muted"
    >
      {{ note }}
    </p>
    <div class="clear-both grid gap-3 pt-3 min-[30rem]:grid-cols-2">
      <label
        v-for="(ability, index) in abilities"
        :key="ability"
      >
        <span class="block text-[15px]">{{ $t(`canada.ability.${ability}`) }}</span>
        <select
          class="field mt-1 w-full"
          @change="set(index, $event)"
        >
          <option
            v-for="level in [3, 4, 5, 6, 7, 8, 9, 10]"
            :key="level"
            :value="level"
            :selected="level === model[index]"
          >{{ label(level, index) }}</option>
        </select>
      </label>
    </div>
  </fieldset>
</template>
