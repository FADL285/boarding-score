<script setup lang="ts">
import type { Outcome } from '~~/lib/types'

defineProps<{ checks: { id: string, outcome: Outcome, text: string }[] }>()
const icons = { met: 'i-lucide-check', not_met: 'i-lucide-x', unknown: 'i-lucide-circle-help', not_applicable: 'i-lucide-minus' }
</script>

<template>
  <ul>
    <li
      v-for="check in checks"
      :key="check.id"
      class="flex items-start gap-3 border-b border-default py-3"
    >
      <UIcon
        :name="icons[check.outcome]"
        class="mt-1 size-5 shrink-0"
        :class="{ 'text-warm': check.outcome === 'not_met' }"
      />
      <p>
        <span class="block text-sm text-muted">{{ $t(`outcome.${check.outcome}`) }}</span>
        {{ check.text }}
      </p>
    </li>
  </ul>
</template>
