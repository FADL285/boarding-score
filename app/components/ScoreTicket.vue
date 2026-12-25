<script setup lang="ts">
import { refDebounced, useElementVisibility } from '@vueuse/core'

defineOptions({ inheritAttrs: false })
const props = defineProps<{
  to: string
  /** Shown in the slim bar and read out once changes settle. */
  scores: { id: string, label: string, value: number | string }[]
  /** Barcode lines per factor. */
  lines: number[]
  mark: number | null
  caption: string
}>()

const ticket = useTemplateRef('ticket')
const visible = useElementVisibility(ticket, { initialValue: true })
const announced = refDebounced(computed(() => props.scores.map(({ label, value }) => `${label}: ${value}`).join('. ')), 700)
</script>

<template>
  <section
    ref="ticket"
    class="ticket"
    v-bind="$attrs"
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
        {{ to }}
      </p>
    </div>
    <slot />
    <BarcodeLines
      v-if="lines.length"
      class="mt-5"
      :groups="lines"
      :mark="mark"
    />
    <p
      v-if="caption"
      class="mt-2 text-sm text-paper-dim"
    >
      {{ caption }}
    </p>
    <p class="ticket-stub flex items-center text-sm leading-snug">
      {{ $t('calc.stub') }}
    </p>
  </section>
  <p
    class="sr-only"
    aria-live="polite"
  >
    {{ announced }}
  </p>
  <div
    v-show="!visible"
    data-score-bar
    class="score-bar fixed inset-x-0 bottom-0 z-10 flex justify-around gap-4 border-t border-paper-line bg-paper px-5 py-2.5 text-paper-text"
    aria-hidden="true"
  >
    <span
      v-for="{ id, label, value } in scores"
      :key="id"
    >{{ label }} <b class="text-xl">{{ value }}</b></span>
  </div>
</template>
