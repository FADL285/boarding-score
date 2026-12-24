<script setup lang="ts">
const { t } = useI18n()
const sections = ['advice', 'numbers', 'scams', 'licence'] as const

useSeoMeta({ title: () => t('terms.title'), description: () => t('terms.lead') })
</script>

<template>
  <article class="prose-page">
    <h1 class="text-3xl font-semibold">
      {{ $t('terms.title') }}
    </h1>
    <p class="mt-4 text-lg text-muted">
      {{ $t('terms.lead') }}
    </p>
    <template
      v-for="section in sections"
      :key="section"
    >
      <h2>{{ $t(`terms.${section}.title`) }}</h2>
      <p>{{ $t(`terms.${section}.text`) }}</p>
    </template>
  </article>
</template>
