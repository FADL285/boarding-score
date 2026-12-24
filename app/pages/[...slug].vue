<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()

useSeoMeta({ title: () => t('missing.title'), robots: 'noindex' })
</script>

<template>
  <div>
    <h1 class="text-3xl font-semibold">
      {{ $t('missing.title') }}
    </h1>
    <p class="mt-4 text-lg text-muted">
      {{ $t('missing.text') }}
    </p>
    <NuxtLink
      :to="localePath('/')"
      class="mt-4 inline-flex min-h-11 items-center underline underline-offset-4"
    >{{ $t('missing.home') }}</NuxtLink>
  </div>
</template>
