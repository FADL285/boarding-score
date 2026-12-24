<script setup lang="ts">
import arabicFont from '@fontsource-variable/alexandria/files/alexandria-arabic-wght-normal.woff2?url'
import latinFont from '@fontsource-variable/alexandria/files/alexandria-latin-wght-normal.woff2?url'

const { locale, t } = useI18n()
const head = useLocaleHead()
/** Loaded early, so the page does not move when its letters arrive. */
const fonts = computed(() => locale.value === 'ar' ? [arabicFont, latinFont] : [latinFont])

useHead(() => ({
  htmlAttrs: head.value.htmlAttrs,
  link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }, ...fonts.value.map(href => ({ rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href }) as const), ...(head.value.link ?? [])],
  meta: head.value.meta,
  titleTemplate: title => (title ? `${title} | Boarding Score` : 'Boarding Score')
}))
useSeoMeta({ ogSiteName: 'Boarding Score', description: () => t('home.lead') })
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
