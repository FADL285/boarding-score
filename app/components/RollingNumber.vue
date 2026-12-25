<script setup lang="ts">
import { usePreferredReducedMotion, useTransition } from '@vueuse/core'

const props = defineProps<{ value: number }>()
const motion = usePreferredReducedMotion()
const shown = useTransition(() => props.value, { duration: 320, disabled: computed(() => motion.value === 'reduce') })
</script>

<template>
  <span
    class="tabular-nums"
    :data-value="value"
  >{{ Math.round(shown) }}</span>
</template>
