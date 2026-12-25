<script setup lang="ts">
const { enabled } = useAi()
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
    <!-- The chat button would cover the last links. -->
    <SiteFooter :class="{ 'pb-24': enabled.length }" />
    <LazyChatWidget v-if="enabled.length" />
  </div>
</template>
