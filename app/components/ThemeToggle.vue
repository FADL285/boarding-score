<script setup lang="ts">
import { useMounted } from '@vueuse/core'

const ready = useMounted()
const colorMode = useColorMode()

// Going back to the system's own scheme removes the override instead of pinning it.
function toggle(): void {
  const target = colorMode.value === 'dark' ? 'light' : 'dark'
  const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  colorMode.preference = target === system ? 'system' : target
}
</script>

<template>
  <UButton
    color="neutral"
    variant="ghost"
    square
    class="size-11 justify-center text-current"
    :inert="!ready"
    @click="toggle"
  >
    <span class="dark:hidden">
      <UIcon
        name="i-lucide-moon"
        class="block size-5"
      />
      <span class="sr-only">{{ $t('nav.dark') }}</span>
    </span>
    <span class="hidden dark:block">
      <UIcon
        name="i-lucide-sun"
        class="block size-5"
      />
      <span class="sr-only">{{ $t('nav.light') }}</span>
    </span>
  </UButton>
</template>
