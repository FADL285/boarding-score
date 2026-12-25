<script setup lang="ts">
import data from '~~/data/dv.json'
import { dvState } from '~~/lib/fees'
import type { DvStatus } from '~~/lib/schemas'

const { t } = useI18n()
const { day, money } = useFormats()
const today = useToday()
const status = data as DvStatus
const state = computed(() => dvState(status, today.value))
const rules = ['birth', 'school', 'passport', 'once', 'fee', 'after'] as const
const numbers = computed(() => ({
  amount: money(status.entry.fee.amount, status.entry.fee.currency),
  from: day(status.entry.passportFrom),
  visas: status.entry.visas.toLocaleString('en-GB'),
  share: status.entry.countryShare
}))
const date = computed(() => state.value === 'open' ? status.closes : status.opens)

usePageMeta(() => t('dv.title'), () => t('dv.lead'))
</script>

<template>
  <div class="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.12fr] lg:grid-rows-[auto_1fr]">
    <PageHead
      :title="$t('dv.title')"
      :lead="$t('dv.lead')"
    />
    <!-- Two separate columns on wide screens, so a tall card leaves no gap beside it. On phones this wrapper disappears. -->
    <div class="contents lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:block lg:space-y-8">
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
        <div
          v-if="state === 'not_open'"
          class="mt-3 space-y-2 text-[15px]"
        >
          <p>{{ $t('dv.why') }}</p>
          <p v-if="today <= status.papersUntil">
            {{ $t('dv.next', { date: day(status.papersUntil) }) }}
          </p>
          <p>{{ $t('dv.checked') }}</p>
        </div>
        <p class="ticket-stub flex items-center">
          <ExternalLink
            :href="status.officialSite"
            class="inline-flex min-h-11 items-center font-semibold underline decoration-accent-mark decoration-2 underline-offset-4"
          >
            {{ $t('dv.site') }}
          </ExternalLink>
        </p>
      </section>
      <div class="order-last space-y-8">
        <section>
          <h2 class="text-2xl font-semibold">
            {{ $t('dv.scam.title') }}
          </h2>
          <p class="mt-2 text-muted">
            {{ $t(state === 'open' ? 'dv.scam.open' : 'dv.scam.text') }}
          </p>
        </section>
        <section v-if="state === 'not_open'">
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
                <SourceNote
                  :value="order"
                  class="mt-1"
                />
              </p>
            </li>
          </ul>
        </section>
      </div>
    </div>
    <section>
      <h2 class="text-2xl font-semibold">
        {{ $t('dv.entry.title') }}
      </h2>
      <dl class="mt-1">
        <div
          v-for="rule in rules"
          :key="rule"
          class="border-b border-default py-3"
        >
          <dt class="font-semibold">
            {{ $t(`dv.entry.${rule}.title`) }}
          </dt>
          <dd class="text-muted">
            {{ $t(`dv.entry.${rule}.text`, numbers) }}
          </dd>
        </div>
      </dl>
      <p class="mt-3">
        {{ $t('dv.entry.note') }}
      </p>
      <p class="mt-3 text-muted">
        <SourceNote :value="status.entry" />
      </p>
    </section>
  </div>
</template>
