<script setup lang="ts">
import type { GuideId } from '~~/lib/guides'
import { guideIds, guides } from '~~/lib/guides'

definePageMeta({ validate: route => guideIds.includes(route.params.id as GuideId) })

const { locale } = useI18n()
const localePath = useLocalePath()
const id = useRoute().params.id as GuideId

const { data: guide } = await useAsyncData(`guide-${id}-${locale.value}`, async () => {
  const { title, lead, body } = await readGuide(id, locale.value)
  const { marked } = await import('marked')
  return { title, lead, html: await marked.parse(body) }
})

usePageMeta(() => guide.value?.title ?? '', () => guide.value?.lead ?? '', 'article')
</script>

<template>
  <article
    v-if="guide"
    class="prose-page"
  >
    <h1 class="text-3xl leading-tight font-semibold sm:text-4xl rtl:leading-snug">
      {{ guide.title }}
    </h1>
    <p class="mt-4 text-lg text-muted">
      {{ guide.lead }}
    </p>
    <!-- Our own Markdown from content/guides, turned into HTML when the site is built. -->
    <!-- eslint-disable-next-line vue/no-v-html -->
    <div v-html="guide.html" /> <!-- nosemgrep: robusta-vibe-vue-v-html -->
    <p class="mt-8 flex flex-wrap gap-x-6">
      <NuxtLink
        v-if="id !== 'sources-and-scams' && id !== 'job-offer-europe'"
        :to="localePath(`/${id}`)"
        class="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
      >{{ $t('guides.calculator') }}</NuxtLink>
      <NuxtLink
        :to="localePath('/compare')"
        class="inline-flex min-h-11 items-center underline underline-offset-4"
      >{{ $t('guides.compare') }}</NuxtLink>
      <NuxtLink
        :to="localePath('/guides')"
        class="inline-flex min-h-11 items-center underline underline-offset-4"
      >{{ $t('guides.all') }}</NuxtLink>
    </p>
    <h2>{{ $t('guides.sources') }}</h2>
    <ul>
      <li
        v-for="source in guides[id].sources"
        :key="source.sources.join()"
      >
        <SourceNote :value="source" />
      </li>
    </ul>
  </article>
</template>
