<script setup lang="ts">
const { t } = useI18n()
const head = useLocaleHead()

useHead(() => ({
  htmlAttrs: head.value.htmlAttrs,
  link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }, ...(head.value.link ?? [])],
  meta: head.value.meta,
  titleTemplate: title => (title ? `${title} | Boarding Score` : 'Boarding Score')
}))
useSeoMeta({ ogSiteName: 'Boarding Score', ogType: 'website', description: () => t('home.lead') })
</script>

<template>
  <UApp>
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
