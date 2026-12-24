<script setup lang="ts">
const { locale, locales } = useI18n()
const localePath = useLocalePath()
const switchLocalePath = useSwitchLocalePath()
const pages = ['compare', 'dates', 'fees', 'dv'] as const
const other = computed(() => locales.value.find(item => item.code !== locale.value)!)
</script>

<template>
  <header class="page flex flex-wrap items-center py-3 min-[360px]:gap-x-1">
    <NuxtLink
      :to="localePath('/')"
      class="me-auto inline-flex min-h-11 items-center gap-2 text-base font-bold min-[360px]:text-lg sm:gap-2.5 sm:text-xl"
    ><img
      src="/favicon.svg"
      alt=""
      width="32"
      height="32"
      class="size-7 rounded-[6px] sm:size-8 sm:rounded-[7px] ring-1 ring-white/25"
    >Boarding Score</NuxtLink>
    <nav
      :aria-label="$t('nav.label')"
      class="order-last -mx-1 flex w-[calc(100%+.5rem)] flex-wrap min-[360px]:-mx-1.5 min-[360px]:w-[calc(100%+.75rem)] min-[390px]:-mx-2 min-[390px]:w-[calc(100%+1rem)] md:order-none md:mx-0 md:w-auto"
    >
      <NuxtLink
        v-for="page in pages"
        :key="page"
        :to="localePath(`/${page}`)"
        class="inline-flex min-h-11 items-center rounded-md px-1 text-sm underline-offset-8 min-[360px]:px-1.5 min-[390px]:px-2 min-[390px]:text-[15px] hover:bg-elevated aria-[current=page]:underline md:px-3"
      >{{ $t(`nav.${page}`) }}</NuxtLink>
    </nav>
    <NuxtLink
      :to="switchLocalePath(other.code)"
      :lang="other.language"
      :hreflang="other.language"
      class="inline-flex min-h-11 items-center rounded-md px-1 hover:bg-elevated min-[360px]:px-2 sm:px-3"
    >{{ other.name }}</NuxtLink>
    <ThemeToggle />
  </header>
</template>
