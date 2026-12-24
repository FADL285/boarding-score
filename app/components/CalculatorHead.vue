<script setup lang="ts">
defineProps<{ title: string, lead: string, saved: boolean }>()
defineEmits<{ clear: [] }>()
</script>

<template>
  <div>
    <h1 class="text-3xl leading-tight font-semibold sm:text-4xl rtl:leading-snug">
      {{ title }}
    </h1>
    <p class="mt-3 max-w-[58ch] text-lg text-muted">
      {{ lead }}
    </p>
    <div class="mt-3 flex min-h-11 flex-wrap items-center gap-x-4 text-[15px]">
      <span>{{ saved ? $t('calc.saved') : $t('calc.sample') }}</span>
      <button
        v-if="saved"
        type="button"
        class="min-h-11 cursor-pointer underline underline-offset-4"
        @click="$emit('clear')"
      >
        {{ $t('calc.delete') }}
      </button>
    </div>
  </div>
</template>
