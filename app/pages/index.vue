<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()
const tools = ['guides', 'compare', 'dates', 'fees', 'dv'] as const
const starts = [
  { id: 'country', to: '/compare' },
  { id: 'offer', to: '/guides/job-offer-europe' },
  { id: 'money', to: '/guides/sources-and-scams' }
] as const
const routes = ['australia', 'canada', 'austria', 'germany'] as const

usePageMeta(() => t('home.title'), () => t('home.lead'))
</script>

<template>
  <div class="grid items-start gap-10 lg:grid-cols-[1fr_1.12fr] lg:grid-rows-[auto_1fr] lg:gap-16">
    <div>
      <h1 class="text-3xl leading-tight font-semibold sm:text-4xl rtl:leading-snug">
        {{ $t('home.title') }}
      </h1>
      <p class="mt-5 max-w-[58ch] text-lg text-muted">
        {{ $t('home.lead') }}
      </p>
      <OtherLanguage />
    </div>

    <section
      class="ticket lg:col-start-2 lg:row-span-2 lg:row-start-1"
      aria-labelledby="routes"
    >
      <h2
        id="routes"
        class="text-xl font-semibold"
      >
        {{ $t('home.routes') }}
      </h2>
      <ul class="mt-3">
        <li
          v-for="route in routes"
          :key="route"
          class="border-t border-paper-line py-4 first:border-0"
        >
          <h3 class="flex flex-wrap items-center justify-between gap-x-4 font-semibold">
            <NuxtLink
              :to="localePath(`/${route}`)"
              class="inline-flex min-h-11 items-center text-lg underline decoration-accent-mark decoration-2 underline-offset-4"
            >{{ $t(`${route}.title`) }}</NuxtLink>
          </h3>
          <p class="text-[15px] text-paper-dim">
            {{ $t(`routes.${route}.text`) }}
          </p>
        </li>
      </ul>
      <p class="ticket-stub flex items-center text-sm leading-snug">
        {{ $t('home.stub') }}
      </p>
    </section>

    <div>
      <h2 class="text-lg font-semibold">
        {{ $t('home.start.title') }}
      </h2>
      <ul class="mt-1">
        <li
          v-for="start in starts"
          :key="start.id"
          class="border-b border-default"
        >
          <NuxtLink
            :to="localePath(start.to)"
            class="flex min-h-12 items-center py-2 underline underline-offset-4"
          >{{ $t(`home.start.${start.id}`) }}</NuxtLink>
        </li>
      </ul>
      <h2 class="mt-9 text-lg font-semibold">
        {{ $t('home.more') }}
      </h2>
      <ul class="mt-1">
        <li
          v-for="tool in tools"
          :key="tool"
          class="border-b border-default py-2"
        >
          <NuxtLink
            :to="localePath(`/${tool}`)"
            class="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
          >{{ $t(`${tool}.title`) }}</NuxtLink>
          <p class="text-[15px] text-muted">
            {{ $t(`home.tools.${tool}`) }}
          </p>
        </li>
      </ul>
      <h2 class="mt-9 text-lg font-semibold">
        {{ $t('scam.title') }}
      </h2>
      <p class="mt-1 max-w-[58ch] text-muted">
        {{ $t('scam.text') }}
      </p>
    </div>
  </div>
</template>
