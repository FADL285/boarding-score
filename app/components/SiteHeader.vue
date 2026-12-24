<script setup lang="ts">
const { locale, locales } = useI18n()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
const other = computed(() => locales.value.find(item => item.code !== locale.value)!)
</script>

<template>
  <header class="page flex items-center gap-1 py-3">
    <NuxtLink
      :to="localePath('/')"
      class="me-auto inline-flex min-h-11 items-center text-xl font-bold"
    >Boarding Score</NuxtLink>
    <NuxtLink
      :to="switchLocalePath(other.code)"
      :lang="other.language"
      :hreflang="other.language"
      class="inline-flex min-h-11 items-center rounded-md px-3 hover:bg-elevated"
    >{{ other.name }}</NuxtLink>
    <ThemeToggle />
  </header>
</template>
