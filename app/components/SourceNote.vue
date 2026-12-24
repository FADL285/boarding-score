<script setup lang="ts">
import allSources from '~~/data/sources.json'

const props = defineProps<{ value: { sources: string[], sourceType: string, lastVerified: string } }>()
const links = computed(() => allSources.filter(source => props.value.sources.includes(source.id)))
</script>

<template>
  <SourceBadge :value="value">
    <ExternalLink
      v-for="link in links"
      :key="link.id"
      :href="link.url"
      lang="en"
      dir="ltr"
      class="inline-block py-1 underline underline-offset-4"
    >
      {{ link.title }}
    </ExternalLink>
  </SourceBadge>
</template>
