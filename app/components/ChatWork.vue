<script setup lang="ts">
import type { Work } from '~~/lib/conversation'

defineProps<{ work: Work }>()
</script>

<template>
  <ul>
    <li v-if="work.switched">
      {{ $t('askAi.switched') }}
    </li>
    <li
      v-for="page in work.pages"
      :key="page"
      class="flex items-start gap-2"
    >
      <UIcon
        name="i-lucide-file-text"
        class="mt-0.5 size-4 shrink-0"
      />
      {{ $t('askAi.opened', { page }) }}
    </li>
  </ul>
</template>
