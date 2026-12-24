<script setup lang="ts">
import { useMounted } from '@vueuse/core'
import data from '~~/data/fees.json'
import { canadaFunds, canadaRules, canadaSample } from '~~/lib/canada'
import { familySample, mostChildren, readFamily, totalFees } from '~~/lib/fees'
import { germanyRules } from '~~/lib/germany'
import type { RouteFees } from '~~/lib/schemas'

const { t } = useI18n()
const { money } = useFormats()
const today = useToday()
const ready = useMounted()
const { state: family, isSaved, change, clear } = useSaved('family', familySample, readFamily)
const all = data as RouteFees[]
const chosen = ref(all[0]!.id)

useSeoMeta({ title: () => t('fees.title'), description: () => t('fees.lead') })

const options = all.map(({ id }) => id)
const names = computed(() => options.map(value => ({ value, label: `${t(`country.${countryOf(value)}`)}${value.startsWith('au-') ? ` ${value.slice(3)}` : ''}` })))
const countryOf = (id: string) => ({ au: 'australia', ca: 'canada', at: 'austria', de: 'germany' } as const)[id.slice(0, 2) as 'au' | 'ca' | 'at' | 'de']

const route = computed(() => all.find(item => item.id === chosen.value)!)
const country = computed(() => countryOf(chosen.value))
const result = computed(() => totalFees(route.value, family.value))
const partner = computed({ get: () => family.value.partner, set: value => change({ partner: value }) })
const children = computed({ get: () => family.value.children, set: value => change({ children: value }) })

const canada = computed(() => canadaFunds({ ...canadaSample, familySize: 1 + Number(family.value.partner) + family.value.children }))
const germany = computed(() => {
  const year = Number(today.value.slice(0, 4))
  return { year, amount: germanyRules.livingCosts.monthly.find(row => row.year === year)?.amount ?? null }
})
</script>

<template>
  <div class="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[1fr_1.12fr]">
    <div>
      <CalculatorHead
        :title="$t('fees.title')"
        :lead="$t('fees.lead')"
        :saved="isSaved"
        @clear="clear"
      />
      <form
        class="mt-4"
        :inert="!ready"
        @submit.prevent
      >
        <ChoiceField
          v-model="chosen"
          :legend="$t('fees.route')"
          :options="names"
        />
        <div class="border-b border-default py-3">
          <TickField
            v-model="partner"
            :label="$t('fees.partner')"
          />
        </div>
        <RangeField
          v-model="children"
          class="py-4"
          :label="$t('fees.children')"
          :min="0"
          :max="mostChildren"
          :text="String"
        />
      </form>
    </div>

    <section
      class="ticket"
      aria-labelledby="total"
    >
      <h2
        id="total"
        class="text-sm text-paper-dim"
      >
        {{ $t('fees.total') }}
        <span class="block text-lg font-semibold text-paper-text">{{ $t(`route.${chosen}.name`) }}</span>
      </h2>
      <p
        class="mt-1 text-4xl font-bold tabular-nums sm:text-5xl"
        data-total
      >
        {{ money(result.total, route.currency) }}
      </p>
      <p class="mt-2 text-[15px]">
        {{ $t(result.complete ? 'fees.complete' : 'fees.atLeast') }}
      </p>
      <dl class="mt-4">
        <div
          v-for="line in result.lines"
          :key="line.id"
          class="flex justify-between gap-6 border-t border-paper-line py-2.5"
        >
          <dt>{{ $t(`fees.charge.${line.id}`) }}</dt>
          <dd class="text-end whitespace-nowrap tabular-nums">
            {{ line.amount === null ? $t('unconfirmed') : money(line.amount, route.currency) }}
          </dd>
        </div>
      </dl>
      <template v-if="route.conditional.length">
        <h3 class="mt-4 text-sm text-paper-dim">
          {{ $t('fees.maybe') }}
        </h3>
        <dl class="mt-1">
          <div
            v-for="line in route.conditional"
            :key="line.id"
            class="flex justify-between gap-6 border-t border-paper-line py-2.5"
          >
            <dt>{{ $t(`fees.charge.${line.id}`) }}</dt>
            <dd class="text-end whitespace-nowrap tabular-nums">
              {{ money(line.amount, route.currency) }}
            </dd>
          </div>
        </dl>
      </template>
      <p class="mt-3 text-paper-dim">
        <SourceNote :value="route" />
      </p>
      <p class="ticket-stub flex items-center text-sm leading-snug">
        {{ $t('fees.stub') }}
      </p>
    </section>

    <section>
      <h2 class="text-2xl font-semibold">
        {{ $t('fees.funds.title') }}
      </h2>
      <template v-if="country === 'canada'">
        <p class="mt-3 flex flex-wrap justify-between gap-x-6 text-lg">
          <span>{{ $t('fees.funds.canada', { size: canada.size }) }}</span>
          <b
            class="font-semibold tabular-nums"
            data-funds
          >{{ money(canada.amount, 'CAD') }}</b>
        </p>
        <p class="mt-1 text-muted">
          {{ $t('fees.funds.canadaText') }}
        </p>
        <p class="mt-2 text-muted">
          <SourceNote :value="canadaRules.funds" />
        </p>
      </template>
      <template v-else-if="country === 'germany'">
        <p class="mt-3 flex flex-wrap justify-between gap-x-6 text-lg">
          <span>{{ $t('fees.funds.germany', { year: germany.year }) }}</span>
          <b class="font-semibold tabular-nums">{{ germany.amount === null ? $t('unconfirmed') : money(germany.amount, 'EUR') }}</b>
        </p>
        <p class="mt-1 text-muted">
          {{ $t('fees.funds.germanyText') }}
        </p>
        <p class="mt-2 text-muted">
          <SourceNote :value="germanyRules.livingCosts" />
        </p>
      </template>
      <template v-else>
        <p class="mt-3 text-lg font-semibold">
          {{ $t('unconfirmed') }}
        </p>
        <p class="mt-1 text-muted">
          {{ $t(`fees.funds.${country}Text`) }}
        </p>
      </template>
    </section>

    <section>
      <h2 class="text-2xl font-semibold">
        {{ $t('fees.not.title') }}
      </h2>
      <p class="mt-3 text-muted">
        {{ $t('fees.not.text') }}
      </p>
      <p
        v-if="country === 'australia'"
        class="mt-3 text-muted"
      >
        {{ $t('fees.pacific') }}
      </p>
    </section>
  </div>
</template>
