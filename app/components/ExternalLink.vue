<script lang="ts">
const files = import.meta.glob<string>('../assets/link-icons/*.png', { eager: true, query: '?url&no-inline', import: 'default' })
const icons = Object.fromEntries(Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.png'.length), url]))
</script>

<script setup lang="ts">
const props = defineProps<{ href: string }>()
const icon = computed(() => icons[new URL(props.href).hostname])
</script>

<template>
  <a :href="href"><img
    v-if="icon"
    :src="icon"
    alt=""
    width="18"
    height="18"
    loading="lazy"
    decoding="async"
    class="me-1.5 inline-block size-[18px] shrink-0 rounded-xs bg-white p-px align-[-0.2em]"
  ><slot /></a>
</template>
