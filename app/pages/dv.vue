<script setup lang="ts">
import data from '~~/data/dv.json'
import { dvState } from '~~/lib/fees'
import type { DvStatus } from '~~/lib/schemas'

const { t } = useI18n()
const { day } = useFormats()
const today = useToday()
const status = data as DvStatus
const state = computed(() => dvState(status, today.value))
const date = computed(() => state.value === 'open' ? status.closes : status.opens)

useSeoMeta({ title: () => t('dv.title'), description: () => t('dv.lead') })
</script>

<template>
  <div class="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.12fr]">
    <PageHead
      :title="$t('dv.title')"
      :lead="$t('dv.lead')"
    />
    <section
      class="ticket"
      aria-labelledby="status"
    >
      <h2
        id="status"
        class="text-sm text-paper-dim"
      >
        {{ $t('dv.program', { program: status.program }) }}
      </h2>
      <p
        class="mt-1 text-3xl leading-snug font-bold"
        :data-state="state"
      >
        {{ state === 'open' && !date ? $t('dv.state.open_undated') : $t(`dv.state.${state}`, { date: date ? day(date) : '' }) }}
      </p>
      <p class="mt-3">
        <SourceNote :value="status" />
      </p>
      <p
        v-if="status.sourceType === 'secondary'"
        class="mt-3 text-[15px]"
      >
        {{ $t('dv.checked') }}
      </p>
      <p class="ticket-stub flex items-center">
        <a
          :href="status.officialSite"
          class="inline-flex min-h-11 items-center font-semibold underline decoration-accent-mark decoration-2 underline-offset-4"
        >{{ $t('dv.site') }}</a>
      </p>
    </section>
    <section>
      <h2 class="text-2xl font-semibold">
        {{ $t('dv.scam.title') }}
      </h2>
      <p class="mt-2 text-muted">
        {{ $t(state === 'open' ? 'dv.scam.open' : 'dv.scam.text') }}
      </p>
    </section>
    <section v-if="state === 'closed'">
      <h2 class="text-2xl font-semibold">
        {{ $t('dv.orders.title') }}
      </h2>
      <ul class="mt-1">
        <li
          v-for="order in status.orders"
          :key="order.id"
          class="border-b border-default py-3"
        >
          <time
            :datetime="order.date"
            class="font-semibold"
          >{{ day(order.date) }}</time>
          <p class="text-muted">
            {{ $t(`dv.orders.${order.id}`) }}
          </p>
        </li>
      </ul>
    </section>
  </div>
</template>
