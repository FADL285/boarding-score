<script setup lang="ts">
import { ageOn, isDate } from '~~/lib/core'

const props = defineProps<{ today: string }>()
const model = defineModel<string | null>({ required: true })
const { locale } = useI18n()
const failed = ref(false)
/** What the visitor typed stays visible even when it is refused. */
const draft = ref(model.value)
const open = ref(Boolean(model.value))
watch(model, (date) => {
  if (date) {
    draft.value = date
    open.value = true
    failed.value = false
  } else if (!failed.value) {
    draft.value = null
  }
})

function set(event: Event): void {
  const { value } = event.target as HTMLInputElement
  const valid = isDate(value) && value < props.today && ageOn(value, props.today) < 100
  draft.value = value
  // While a year is being typed the browser reports years such as 0019, so those wait until the visitor leaves the field.
  if (event.type === 'change' && value.startsWith('0')) return
  failed.value = value !== '' && !valid
  const date = valid ? value : null
  if (date !== model.value) model.value = date
}
</script>

<template>
  <details
    :open="open"
    data-not-sent="birth"
    class="text-[15px]"
    @toggle="open = ($event.target as HTMLDetailsElement).open"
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
      :value="draft"
      :max="today"
      :aria-invalid="failed"
      aria-describedby="birth-note"
      @change="set"
      @blur="set"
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
