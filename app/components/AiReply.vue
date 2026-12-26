<script setup lang="ts">
import { parseReply } from '~~/lib/reply'
import type { Inline } from '~~/lib/reply'

const props = defineProps<{ text: string, links: string[] }>()
const blocks = computed(() => parseReply(props.text, props.links))

/** Text nodes, bold and checked links only. A reply never becomes HTML. */
const Content = ({ parts }: { parts: Inline[] }) => parts.map(part => part.kind === 'bold'
  ? h('b', part.text)
  : part.kind === 'link' ? h('a', { href: part.url, class: 'underline underline-offset-4 break-words' }, part.text) : part.text)
Content.props = ['parts']
</script>

<template>
  <div class="space-y-3 wrap-anywhere">
    <template
      v-for="(block, index) in blocks"
      :key="index"
    >
      <p
        v-if="block.kind === 'paragraph'"
        dir="auto"
      >
        <Content :parts="block.content" />
      </p>
      <component
        :is="block.ordered ? 'ol' : 'ul'"
        v-else
        :start="block.start"
        dir="auto"
        class="space-y-1 ps-6"
        :class="block.ordered ? 'list-decimal' : 'list-disc'"
      >
        <li
          v-for="(item, row) in block.items"
          :key="row"
        >
          <Content :parts="item" />
        </li>
      </component>
    </template>
  </div>
</template>
