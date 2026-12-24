<script setup lang="ts" generic="T extends string">
defineProps<{ legend: string, note?: string, options: { value: T, label: string, note?: string }[] }>()
const model = defineModel<T>({ required: true })
const name = useId()
</script>

<template>
  <fieldset
    class="border-b border-default py-4"
    :aria-describedby="note ? `${name}-note` : undefined"
  >
    <legend class="float-start w-full font-semibold">
      {{ legend }}
    </legend>
    <p
      v-if="note"
      :id="`${name}-note`"
      class="clear-both pt-1 text-[15px] text-muted"
    >
      {{ note }}
    </p>
    <div class="clear-both flex flex-wrap gap-2 pt-3">
      <label
        v-for="option in options"
        :key="option.value"
        class="chip gap-2"
      >
        <input
          v-model="model"
          type="radio"
          :name="name"
          :value="option.value"
          class="sr-only"
        >
        <span>{{ option.label }}</span>
        <span
          v-if="option.note"
          class="text-sm font-normal"
        >{{ option.note }}</span>
      </label>
    </div>
  </fieldset>
</template>
