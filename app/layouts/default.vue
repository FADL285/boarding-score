<script setup lang="ts">
const localePath = useLocalePath()
</script>

<template>
  <div class="flex min-h-dvh flex-col">
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-paper focus:px-4 focus:py-3 focus:text-paper-text"
    >{{ $t('nav.skip') }}</a>
    <SiteHeader />
    <main
      id="main"
      tabindex="-1"
      class="page flex-1 py-8 sm:py-14"
    >
      <slot />
    </main>
    <footer class="page border-t border-default py-7 text-[15px] text-muted">
      <p class="max-w-[68ch]">
        {{ $t('footer.disclaimer') }}
      </p>
      <nav
        :aria-label="$t('footer.label')"
        class="mt-3 flex flex-wrap gap-x-6"
      >
        <NuxtLink
          v-for="page in ['guides', 'sources', 'connect', 'terms', 'privacy'] as const"
          :key="page"
          :to="localePath(`/${page}`)"
          class="inline-flex min-h-11 items-center underline underline-offset-4"
        >{{ $t(`${page}.title`) }}</NuxtLink>
        <a
          href="https://github.com/FADL285/boarding-score"
          class="inline-flex min-h-11 items-center underline underline-offset-4"
        >{{ $t('footer.source') }}</a>
      </nav>
    </footer>
  </div>
</template>
