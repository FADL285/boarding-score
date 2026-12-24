<script setup lang="ts">
const { locale, locales } = useI18n()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
const pages = ['compare', 'dates', 'fees', 'dv'] as const
const other = computed(() => locales.value.find(item => item.code !== locale.value)!)
</script>

<template>
  <header class="page flex flex-wrap items-center gap-x-1 py-3">
    <NuxtLink
      :to="localePath('/')"
      class="me-auto inline-flex min-h-11 items-center text-xl font-bold"
    >Boarding Score</NuxtLink>
    <nav
      :aria-label="$t('nav.label')"
      class="order-last -mx-2 flex w-full flex-wrap md:order-none md:mx-0 md:w-auto"
    >
      <NuxtLink
        v-for="page in pages"
        :key="page"
        :to="localePath(`/${page}`)"
        class="inline-flex min-h-11 items-center rounded-md px-2 text-[15px] underline-offset-8 hover:bg-elevated aria-[current=page]:underline md:px-3"
      >{{ $t(`nav.${page}`) }}</NuxtLink>
    </nav>
    <NuxtLink
      :to="switchLocalePath(other.code)"
      :lang="other.language"
      :hreflang="other.language"
      class="inline-flex min-h-11 items-center rounded-md px-3 hover:bg-elevated"
    >{{ other.name }}</NuxtLink>
    <ThemeToggle />
  </header>
</template>
