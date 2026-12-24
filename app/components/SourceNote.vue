<script setup lang="ts">
defineProps<{ value: { sources: string[], sourceType: string, lastVerified: string } }>()
</script>

<template>
  <SourceBadge :value="value">
    <SourceLinks :sources="value.sources" />
  </SourceBadge>
</template>
