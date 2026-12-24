<script setup lang="ts">
import { guideIds } from '~~/lib/guides'

const { t, locale } = useI18n()
const localePath = useLocalePath()

const { data: guides } = await useAsyncData(`guides-${locale.value}`, () =>
  Promise.all(guideIds.map(async (id) => {
    const { title, lead } = await readGuide(id, locale.value)
    return { id, title, lead }
  })))

useSeoMeta({ title: () => t('guides.title'), description: () => t('guides.lead') })
</script>

<template>
  <div>
    <PageHead
      :title="$t('guides.title')"
      :lead="$t('guides.lead')"
    />
    <ul class="mt-6 max-w-[68ch]">
      <li
        v-for="guide in guides"
        :key="guide.id"
        class="border-b border-default py-4"
      >
        <NuxtLink
          :to="localePath(`/guides/${guide.id}`)"
          class="inline-flex min-h-11 items-center text-lg font-semibold underline underline-offset-4"
        >{{ guide.title }}</NuxtLink>
        <p class="text-muted">
          {{ guide.lead }}
        </p>
      </li>
    </ul>
  </div>
</template>
