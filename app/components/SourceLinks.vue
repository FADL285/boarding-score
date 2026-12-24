<script setup lang="ts">
import allSources from '~~/data/sources.json'

const props = defineProps<{ sources: string[] }>()
const links = computed(() => allSources.filter(source => props.sources.includes(source.id)))
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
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
  </span>
</template>
