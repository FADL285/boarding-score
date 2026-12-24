<script setup lang="ts">
// The one address OpenRouter sends a visitor back to. It trades the code for a key and moves on.
definePageMeta({ layout: false })
defineI18nRoute(false)
useSeoMeta({ title: 'OpenRouter', robots: 'noindex' })

const { loadLocaleMessages } = useI18n()
await loadLocaleMessages('ar')

const localePath = useLocalePath()
const { finishSignIn } = useAi()

onMounted(async () => {
  const locale = await finishSignIn()
  await navigateTo(localePath('/connect', locale), { replace: true })
})
</script>

<template>
  <main class="page py-14">
    <h1 class="text-2xl font-semibold">
      OpenRouter
    </h1>
    <p class="mt-3">
      {{ $t('connect.finishing', {}, { locale: 'en' }) }}
    </p>
    <p
      lang="ar"
      dir="rtl"
      class="mt-3"
    >
      {{ $t('connect.finishing', {}, { locale: 'ar' }) }}
    </p>
  </main>
</template>
