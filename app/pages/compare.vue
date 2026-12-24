<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import data from '~~/data/compare.json'
import type { ComparedRoute } from '~~/lib/schemas'

const { t, locale } = useI18n()
const { day, money } = useFormats()
const localePath = useLocalePath()
const today = useToday()
const ready = useMounted()
const all = data as ComparedRoute[]
const filter = ref<'all' | 'without'>('all')
const country = ref<ComparedRoute['country'] | 'all'>('all')
const countries = [...new Set(all.map(route => route.country))]

usePageMeta(() => t('compare.title'), () => t('compare.lead'))

const filters = computed(() => (['all', 'without'] as const).map(value => ({ value, label: t(`compare.${value}`) })))
const routes = computed(() => all
  .filter(route => (filter.value === 'all' || route.jobOffer !== 'yes') && (country.value === 'all' || route.country === country.value))
  .map(route => ({ ...route, pay: route.pay.filter(row => !row.until || row.until >= today.value) })))

/** Routes without an amount of their own say what applies in its place. One whose amounts have all ended is waiting for a new one. */
const payText = (id: string): string => t(all.find(route => route.id === id)!.pay.length
  ? 'unconfirmed'
  : id === 'at-shortage' ? 'compare.pay.agreement' : id === 'de-oc' ? 'compare.pay.funds' : 'compare.pay.none')
const languageText = (route: Pick<ComparedRoute, 'id' | 'language'>): string => {
  if (!route.language) return t('unconfirmed')
  return t(route.language === 'not_listed' ? 'compare.language.not_listed' : `route.${route.id}.language`)
}
const payRow = (row: ComparedRoute['pay'][number]): string => {
  const amount = row.amount === null ? t('unconfirmed') : t(`compare.pay.${row.period}`, { amount: money(row.amount, row.currency) })
  return row.from && row.from > today.value ? t('compare.pay.from', { amount, date: day(row.from) }) : amount
}
/** Amounts read from the same page on the same day share one note. */
const paySources = (route: ComparedRoute): ComparedRoute['pay'] =>
  [...new Map(route.pay.map(row => [[row.sources, row.sourceType, row.lastVerified].join(), row])).values()]
const nationalities = computed(() => {
  const names = new Intl.DisplayNames([locale.value], { type: 'region' })
  return (codes: string[]) => new Intl.ListFormat(locale.value, { type: 'conjunction' }).format(codes.map(code => names.of(code) ?? code))
})
</script>

<template>
  <div>
    <PageHead
      :title="$t('compare.title')"
      :lead="$t('compare.lead')"
    />
    <form
      class="mt-6"
      :inert="!ready"
      @submit.prevent
    >
      <ChoiceField
        v-model="filter"
        :legend="$t('compare.filter')"
        :options="filters"
      />
      <label class="mt-4 block font-semibold">
        {{ $t('compare.country') }}
        <select
          v-model="country"
          class="field mt-1 block"
        >
          <option value="all">{{ $t('compare.anyCountry') }}</option>
          <option
            v-for="id in countries"
            :key="id"
            :value="id"
          >{{ $t(`country.${id}`) }}</option>
        </select>
      </label>
    </form>
    <p
      role="status"
      class="mt-4 text-[15px] text-muted"
    >
      {{ $t('compare.count', { count: routes.length, all: all.length }) }}
    </p>

    <ul>
      <li
        v-for="route in routes"
        :key="route.id"
        :data-route="route.id"
        class="grid gap-x-10 gap-y-3 border-b border-default py-5 sm:py-7 lg:grid-cols-[1fr_1.9fr]"
      >
        <div>
          <p class="text-[15px] text-muted">
            {{ $t(`country.${route.country}`) }}
          </p>
          <h2 class="text-xl font-semibold">
            {{ $t(`route.${route.id}.name`) }}
          </h2>
          <NuxtLink
            v-if="route.calculator"
            :to="localePath(`/${route.calculator}`)"
            class="mt-1 inline-flex min-h-11 items-center underline underline-offset-4"
          >{{ $t('compare.calculate') }}</NuxtLink>
          <p
            v-if="route.points"
            class="mt-2"
          >
            {{ $t('compare.points', route.points) }}
          </p>
        </div>
        <div>
          <dl class="grid gap-x-8 gap-y-2 sm:grid-cols-2 sm:gap-y-4">
            <div class="grid grid-cols-[5.5rem_1fr] items-baseline gap-x-3 sm:block">
              <dt class="text-[15px] text-muted">
                {{ $t('compare.offer.title') }}
              </dt>
              <dd class="font-semibold">
                {{ $t(`compare.offer.${route.jobOffer}`) }}
              </dd>
            </div>
            <div class="grid grid-cols-[5.5rem_1fr] items-baseline gap-x-3 sm:block">
              <dt class="text-[15px] text-muted">
                {{ $t('compare.language.title') }}
              </dt>
              <dd>{{ languageText(route) }}</dd>
            </div>
            <div
              class="sm:col-span-2"
              :class="{ 'grid grid-cols-[5.5rem_1fr] items-baseline gap-x-3 sm:block': !route.pay.length }"
            >
              <dt class="text-[15px] text-muted">
                {{ $t('compare.pay.title') }}
              </dt>
              <dd v-if="!route.pay.length">
                {{ payText(route.id) }}
              </dd>
              <dd
                v-for="row in route.pay"
                :key="`${row.id}-${row.from}`"
                class="flex flex-wrap justify-between gap-x-6 border-b border-default py-2 last:border-0"
              >
                <span>{{ $t(`compare.pay.level.${row.id}`) }}</span>
                <span class="font-semibold tabular-nums">{{ payRow(row) }}</span>
                <span
                  v-if="row.sourceType !== route.sourceType"
                  class="w-full text-sm"
                >{{ $t(`source.${row.sourceType}`) }}</span>
              </dd>
            </div>
          </dl>
          <details class="mt-2">
            <summary class="flex min-h-11 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
              <span class="underline underline-offset-4">{{ $t('compare.more') }}</span>
              <SourceBadge :value="route" />
            </summary>
            <dl class="grid gap-y-3 pt-2">
              <div>
                <dt class="text-[15px] text-muted">
                  {{ $t('compare.jobs') }}
                </dt>
                <dd>{{ $t(`route.${route.id}.jobs`) }}</dd>
              </div>
              <div v-if="route.countries">
                <dt class="text-[15px] text-muted">
                  {{ $t('compare.countries') }}
                </dt>
                <dd>{{ nationalities(route.countries) }}</dd>
              </div>
            </dl>
            <ul class="mt-3 space-y-1 text-muted">
              <li><SourceLinks :sources="route.sources" /></li>
              <li
                v-for="row in paySources(route)"
                :key="`${row.id}-${row.from}`"
              >
                <SourceNote :value="row" />
              </li>
            </ul>
          </details>
        </div>
      </li>
    </ul>

    <section class="mt-10">
      <h2 class="text-lg font-semibold">
        {{ $t('compare.note.title') }}
      </h2>
      <p class="mt-1 max-w-[68ch] text-muted">
        {{ $t('compare.note.text') }}
      </p>
    </section>
  </div>
</template>
