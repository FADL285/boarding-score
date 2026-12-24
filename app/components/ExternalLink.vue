<script lang="ts">
const files = import.meta.glob<string>('../assets/link-icons/*.png', { eager: true, query: '?url&no-inline', import: 'default' })
const icons = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.png'.length), url]))
// Dark marks on a clear background, which would disappear on our pages: both themes are dark.
const dark = new Set(['chatgpt.com', 'enterprise.gov.ie', 'migration.sa.gov.au', 'www.migrationsverket.se'])
</script>

<script setup lang="ts">
const props = defineProps<{ href: string }>()
const host = computed(() => new URL(props.href).hostname)
const icon = computed(() => icons[host.value])
</script>

<template>
  <a :href="href"><svg
    v-if="host === 'github.com'"
    viewBox="0 0 16 16"
    width="18"
    height="18"
    fill="currentColor"
    aria-hidden="true"
    class="me-1.5 inline-block size-[18px] shrink-0 align-[-0.2em]"
  ><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" /></svg><img
    v-else-if="icon"
    :src="icon"
    alt=""
    width="18"
    height="18"
    loading="lazy"
    decoding="async"
    class="me-1.5 inline-block size-[18px] shrink-0 rounded-xs align-[-0.2em]"
    :class="{ 'bg-white/85 p-px': dark.has(host) }"
  ><slot /></a>
</template>
