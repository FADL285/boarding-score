<script setup lang="ts">
import events from '~~/data/timeline.json'

const { t } = useI18n()
const { day } = useFormats()
const localePath = useLocalePath()
const today = useToday()

useSeoMeta({ title: () => t('dates.title'), description: () => t('dates.lead') })

const groups = computed(() => [
  { id: 'next' as const, events: events.filter(event => event.date >= today.value) },
  { id: 'past' as const, events: events.filter(event => event.date < today.value).reverse() }
])
</script>

<template>
  <div>
    <PageHead
      :title="$t('dates.title')"
      :lead="$t('dates.lead')"
    />
    <section
      v-for="group in groups"
      :key="group.id"
      :data-group="group.id"
      class="mt-10"
    >
      <h2 class="text-2xl font-semibold">
        {{ $t(`dates.${group.id}`) }}
      </h2>
      <p
        v-if="!group.events.length"
        class="mt-2 text-muted"
      >
        {{ $t('dates.none') }}
      </p>
      <ol class="mt-3">
        <li
          v-for="event in group.events"
          :key="event.id"
          class="grid gap-x-8 gap-y-1 border-b border-default py-4 sm:grid-cols-[13rem_1fr]"
        >
          <p class="font-semibold">
            <time :datetime="event.date">{{ day(event.date) }}</time>
            <span
              v-if="event.date === today"
              class="ms-2 rounded-sm bg-paper px-1.5 text-sm text-paper-text"
            >{{ $t('dates.today') }}</span>
            <span class="block text-[15px] font-normal text-muted">{{ $t(`country.${event.country}`) }}</span>
          </p>
          <div>
            <h3 class="font-medium">
              {{ $t(`dates.event.${event.id}`) }}
            </h3>
            <p class="mt-1 text-muted">
              <SourceNote :value="event" />
            </p>
          </div>
        </li>
      </ol>
    </section>
    <section class="mt-10">
      <h2 class="text-lg font-semibold">
        {{ $t('dates.draws.title') }}
      </h2>
      <p class="mt-1 text-muted">
        {{ $t('dates.draws.text') }}
      </p>
      <NuxtLink
        :to="localePath({ path: '/canada', hash: '#rounds' })"
        class="inline-flex min-h-11 items-center underline underline-offset-4"
      >{{ $t('dates.draws.link') }}</NuxtLink>
    </section>
  </div>
</template>
