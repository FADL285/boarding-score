<script setup lang="ts">
import sources from '~~/data/sources.json'

const { t } = useI18n()
const sections = ['read', 'unknown', 'calculate', 'update'] as const
const publishers = Object.entries(Object.groupBy(sources, source => source.publisher))

useSeoMeta({ title: () => t('sources.title'), description: () => t('sources.lead') })
</script>

<template>
  <article class="prose-page">
    <h1 class="text-3xl font-semibold">
      {{ $t('sources.title') }}
    </h1>
    <p class="mt-4 text-lg text-muted">
      {{ $t('sources.lead') }}
    </p>
    <template
      v-for="section in sections"
      :key="section"
    >
      <h2>{{ $t(`sources.${section}.title`) }}</h2>
      <p>{{ $t(`sources.${section}.text`) }}</p>
    </template>
    <p class="mt-6">
      {{ $t('sources.mistake') }}
    </p>
    <a
      href="https://github.com/FADL285/boarding-score/issues/new"
      class="inline-flex min-h-11 items-center underline underline-offset-4"
    >{{ $t('sources.report') }}</a>
    <h2>{{ $t('sources.list') }}</h2>
    <section
      v-for="[publisher, pages] in publishers"
      :key="publisher"
      class="border-b border-default py-4"
    >
      <h3 class="flex flex-wrap items-center gap-x-3 font-semibold">
        <bdi lang="en">{{ publisher }}</bdi>
        <span class="rounded-sm border border-current px-1.5 text-sm">{{ $t(pages![0]!.official ? 'source.official' : 'source.secondary') }}</span>
      </h3>
      <ul>
        <li
          v-for="page in pages"
          :key="page.id"
        >
          <a
            :href="page.url"
            lang="en"
            dir="ltr"
            class="inline-block py-1 underline underline-offset-4"
          >{{ page.title }}</a>
        </li>
      </ul>
    </section>
  </article>
</template>
