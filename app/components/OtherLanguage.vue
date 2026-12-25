<script setup lang="ts">
import { useLocalStorage } from '@vueuse/core'

const { locale, locales } = useI18n()
const switchLocalePath = useSwitchLocalePath()
const other = computed(() => locales.value.find(item => item.code !== locale.value)!)

const isClosed = useLocalStorage('boarding-score:language-closed', false, { initOnMounted: true })
const isWanted = ref(false)
onMounted(() => {
  isWanted.value = navigator.language.startsWith(other.value.code)
})
</script>

<template>
  <aside
    v-if="isWanted && !isClosed"
    :lang="other.language"
    :dir="other.dir"
    :aria-label="other.name"
    data-language-offer
    class="language-offer fixed inset-x-4 bottom-4 z-10 mx-auto flex max-w-xl flex-wrap items-center gap-x-5 rounded-md border-2 border-accent-mark bg-paper px-5 py-2 text-paper-text"
  >
    <p class="me-auto">
      {{ $t('otherLanguage.text') }}
    </p>
    <NuxtLink
      :to="switchLocalePath(other.code)"
      :hreflang="other.language"
      class="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
    >{{ $t('otherLanguage.open') }}</NuxtLink>
    <button
      type="button"
      class="min-h-11 cursor-pointer underline underline-offset-4"
      @click="isClosed = true"
    >
      {{ $t('otherLanguage.close') }}
    </button>
  </aside>
</template>
