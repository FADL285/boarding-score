<script setup lang="ts">
const props = defineProps<{ groups: number[], mark: number | null }>()
const gap = 1
/** Keeps a short score looking like a barcode instead of a few wide blocks. */
const narrowest = 40

/** One line per point, with a gap between factors. */
const lines = computed(() => {
  let x = -gap
  return props.groups.filter(points => points > 0).flatMap((points) => {
    x += gap
    return Array.from({ length: points }, () => x++)
  })
})
const end = computed(() => (lines.value.at(-1) ?? -1) + 1)
const markAt = computed(() => props.mark === null ? null : lines.value[props.mark - 1] ?? end.value + props.mark - lines.value.length)
const width = computed(() => Math.max(narrowest, end.value, (markAt.value ?? 0) + 1))
</script>

<template>
  <svg
    :viewBox="`0 0 ${width} 58`"
    preserveAspectRatio="none"
    aria-hidden="true"
    class="h-14 w-full rtl:-scale-x-100"
  >
    <template
      v-for="(x, index) in lines"
      :key="index"
    >
      <rect
        v-if="x !== markAt"
        :x="x + .2"
        y="12"
        width=".6"
        height="46"
        class="barcode-line fill-current"
      />
    </template>
    <rect
      v-if="markAt !== null"
      :x="markAt"
      y="0"
      width="1"
      height="58"
      class="fill-accent-mark"
    />
  </svg>
</template>
