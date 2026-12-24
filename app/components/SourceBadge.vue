<script setup lang="ts">
import { addDays } from '~~/lib/core'

const props = defineProps<{ value: { sourceType: string, lastVerified: string } }>()
const today = useToday()
const isOld = computed(() => addDays(props.value.lastVerified, 90) < today.value)
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
    <span class="rounded-sm border border-current px-1.5 font-semibold">{{ $t(`source.${value.sourceType}`) }}</span>
    <slot />
    <i18n-t
      keypath="source.verified"
      scope="global"
      tag="span"
    >
      <template #date><bdi dir="ltr">{{ value.lastVerified }}</bdi></template>
    </i18n-t>
    <strong v-if="isOld">{{ $t('source.old') }}</strong>
  </span>
</template>
