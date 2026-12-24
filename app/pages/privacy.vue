<script setup lang="ts">
const { t } = useI18n()
const sections = ['answers', 'ai', 'key', 'mcp', 'hosting', 'third'] as const

useSeoMeta({ title: () => t('privacy.title'), description: () => t('privacy.lead') })
</script>

<template>
  <article class="prose-page">
    <h1 class="text-3xl font-semibold">
      {{ $t('privacy.title') }}
    </h1>
    <p class="mt-4 text-lg text-muted">
      {{ $t('privacy.lead') }}
    </p>
    <template
      v-for="section in sections"
      :key="section"
    >
      <h2>{{ $t(`privacy.${section}.title`) }}</h2>
      <p>{{ $t(`privacy.${section}.text`) }}</p>
    </template>
  </article>
</template>
