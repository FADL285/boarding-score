<script setup lang="ts" generic="Patch">
import { useMounted } from '@vueuse/core'

const props = defineProps<{
  rows: { key: string, text: string, patch: Patch, deltas: { label?: string, value: number }[] }[]
  canUndo: boolean
}>()
defineEmits<{ try: [patch: Patch], undo: [] }>()
const { signed } = useFormats()
const ready = useMounted()

const all = ref(false)
const shown = computed(() => all.value ? props.rows : props.rows.slice(0, 5))
</script>

<template>
  <section
    :inert="!ready"
    data-not-sent
  >
    <h2 class="text-2xl font-semibold">
      {{ $t('calc.raise.title') }}
    </h2>
    <p class="mt-1 text-muted">
      {{ rows.length ? $t('calc.raise.text') : $t('calc.raise.none') }}
    </p>
    <button
      v-if="canUndo"
      type="button"
      class="chip mt-3 font-semibold"
      @click="$emit('undo')"
    >
      {{ $t('calc.raise.undo') }}
    </button>
    <ul class="mt-3">
      <li
        v-for="row in shown"
        :key="row.key"
        class="border-b border-default"
      >
        <button
          type="button"
          class="flex min-h-12 w-full cursor-pointer flex-wrap items-center justify-between gap-x-4 py-2.5 text-start hover:bg-elevated"
          @click="$emit('try', row.patch)"
        >
          <span>{{ row.text }}</span>
          <span class="flex flex-wrap gap-x-4 text-[15px] text-muted">
            <span
              v-for="({ label, value }, index) in row.deltas"
              :key="index"
            >{{ label }} <b class="text-warm">{{ signed(value) }}</b></span>
          </span>
        </button>
      </li>
    </ul>
    <button
      v-if="rows.length > shown.length"
      type="button"
      class="mt-1 min-h-11 cursor-pointer underline underline-offset-4"
      @click="all = true"
    >
      {{ $t('calc.raise.all', { count: rows.length }) }}
    </button>
  </section>
</template>
