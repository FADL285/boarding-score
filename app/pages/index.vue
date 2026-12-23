<script setup lang="ts">
const { t } = useI18n()
const localePath = useLocalePath()
const ready = ['australia', 'canada'] as const
const isReady = (route: string): route is typeof ready[number] => (ready as readonly string[]).includes(route)
const routes = ['australia', 'canada', 'austria', 'germany'] as const

useSeoMeta({ title: () => t('home.title'), description: () => t('home.lead') })
</script>

<template>
  <div class="grid items-start gap-10 lg:grid-cols-[1fr_1.12fr] lg:gap-16">
    <div>
      <h1 class="text-3xl leading-tight font-semibold sm:text-4xl rtl:leading-snug">
        {{ $t('home.title') }}
      </h1>
      <p class="mt-5 max-w-[58ch] text-lg text-muted">
        {{ $t('home.lead') }}
      </p>
      <h2 class="mt-9 text-lg font-semibold">
        {{ $t('scam.title') }}
      </h2>
      <p class="mt-1 max-w-[58ch] text-muted">
        {{ $t('scam.text') }}
      </p>
    </div>

    <section
      class="ticket"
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
              v-if="isReady(route)"
              :to="localePath(`/${route}`)"
              class="inline-flex min-h-11 items-center text-lg underline decoration-accent-mark decoration-2 underline-offset-4"
            >{{ $t(`${route}.title`) }}</NuxtLink>
            <template v-else>
              {{ $t(`routes.${route}.name`) }}
              <span class="text-sm font-normal text-paper-dim">{{ $t('home.soon') }}</span>
            </template>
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
  </div>
</template>
