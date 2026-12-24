<script setup lang="ts">
defineProps<{ label: string }>()
const model = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="flex min-h-11 cursor-pointer items-start gap-3 py-2">
    <input
      v-model="model"
      type="checkbox"
      class="mt-0.5 size-5 shrink-0 accent-warm"
    >
    <span>{{ label }}</span>
  </label>
</template>
