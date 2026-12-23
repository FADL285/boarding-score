<script setup lang="ts">
import { ageOn, isDate } from '~~/lib/core'

const props = defineProps<{ today: string }>()
const model = defineModel<string | null>({ required: true })
const { locale } = useI18n()
const failed = ref(false)

function set(event: Event): void {
  const { value } = event.target as HTMLInputElement
  const valid = isDate(value) && value < props.today && ageOn(value, props.today) < 100
  failed.value = value !== '' && !valid
  model.value = valid ? value : null
}
</script>

<template>
  <details
    :open="Boolean(model)"
    class="text-[15px]"
  >
    <summary class="min-h-11 cursor-pointer py-2">
      {{ $t('calc.birth.use') }}
    </summary>
    <label
      for="birth-date"
      class="block font-semibold"
    >{{ $t('calc.birth.label') }}</label>
    <input
      id="birth-date"
      type="date"
      class="field mt-1"
      :lang="locale"
      :value="model"
      :max="today"
      :aria-invalid="failed"
      aria-describedby="birth-note"
      @change="set"
    >
    <p
      id="birth-note"
      class="pt-2 text-muted"
    >
      <strong
        v-if="failed"
        class="block text-warm"
      >{{ $t('calc.birth.error') }}</strong>
      {{ $t('calc.birth.note') }}
    </p>
  </details>
</template>
