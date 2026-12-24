<script setup lang="ts">
defineProps<{ title: string, lead: string }>()
</script>

<template>
  <div>
    <h1 class="text-3xl leading-tight font-semibold sm:text-4xl rtl:leading-snug">
      {{ title }}
    </h1>
    <p class="mt-3 max-w-[62ch] text-lg text-muted">
      {{ lead }}
    </p>
  </div>
</template>
