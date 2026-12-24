<script setup lang="ts">
import type { Factor } from '~~/lib/types'

defineProps<{ country: 'canada' | 'austria' | 'germany', factors: Factor[], total: number }>()
const parts = (factor: Factor) => factor.children.filter(child => child.points > 0)
</script>

<template>
  <table class="w-full border-collapse tabular-nums">
    <thead>
      <tr class="border-b border-default text-[15px] text-muted">
        <th
          scope="col"
          class="py-2 text-start font-medium"
        >
          {{ $t('calc.points.factor') }}
        </th>
        <th
          scope="col"
          class="py-2 ps-3 text-end font-medium"
        >
          {{ $t('calc.points.points') }}
        </th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="factor in factors"
        :key="factor.id"
        class="border-b border-default align-top"
      >
        <th
          scope="row"
          class="py-3 text-start font-medium"
        >
          {{ $t(`${country}.factor.${factor.id}`) }}
          <span
            v-for="part in parts(factor)"
            :key="part.id"
            class="block text-sm font-normal text-muted"
          >{{ $t(`${country}.factor.${part.id}`) }}: {{ part.points }}</span>
          <span
            v-if="factor.combine === 'highest' && parts(factor).length > 1"
            class="block text-sm font-normal text-muted"
          >{{ $t('canada.highest') }}</span>
          <span
            v-if="factor.cap !== null && factor.raw > factor.points"
            class="block text-sm font-normal text-muted"
          >{{ $t('calc.points.cap', { raw: factor.raw, cap: factor.cap }) }}</span>
        </th>
        <td class="py-3 ps-3 text-end">
          {{ (factor.possible ?? 0) > factor.points ? $t('calc.points.range', { points: factor.points, possible: factor.possible }) : factor.points }}
        </td>
      </tr>
    </tbody>
    <tfoot>
      <tr class="font-bold">
        <th
          scope="row"
          class="py-3 text-start"
        >
          {{ $t('calc.points.total') }}
        </th>
        <td class="py-3 ps-3 text-end">
          {{ total }}
        </td>
      </tr>
    </tfoot>
  </table>
</template>
