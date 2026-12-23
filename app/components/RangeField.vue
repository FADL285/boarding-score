<script setup lang="ts">
const props = defineProps<{ label: string, min: number, max: number, text: (value: number) => string }>()
const model = defineModel<number>({ required: true })
const id = useId()
const fill = computed(() => `${(model.value - props.min) / (props.max - props.min) * 100}%`)
</script>

<template>
  <div>
    <div class="flex items-baseline justify-between gap-4">
      <label
        :for="id"
        class="font-semibold"
      >{{ label }}</label>
      <output
        :for="id"
        class="text-lg font-semibold whitespace-nowrap"
      >{{ text(model) }}</output>
    </div>
    <input
      :id="id"
      v-model.number="model"
      type="range"
      :min="min"
      :max="max"
      :aria-valuetext="text(model)"
      :style="{ '--fill': fill }"
      class="range"
    >
  </div>
</template>
