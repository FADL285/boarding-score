<script setup lang="ts">
import { author } from '~~/lib/author'

const { t } = useI18n()
const localePath = useLocalePath()
const { enabled } = useAi()

const groups = computed(() => [
  { title: t('home.routes'), links: (['australia', 'canada', 'austria', 'germany'] as const).map(id => ({ to: `/${id}`, name: t(`country.${id}`) })) },
  { title: t('footer.plan'), links: (['guides', 'compare', 'dates', 'fees', 'dv'] as const).map(id => ({ to: `/${id}`, name: t(`${id}.title`) })) },
  // With no AI company on offer, the connect page would be empty.
  { title: t('footer.label'), links: (['sources', ...(enabled.length ? ['connect'] as const : []), 'privacy', 'terms'] as const).map(id => ({ to: `/${id}`, name: t(`${id}.title`) })) }
])
</script>

<template>
  <footer class="mt-8 border-t border-default bg-elevated/40 text-[15px]">
    <div class="page grid gap-x-16 gap-y-9 pt-10 pb-8 lg:grid-cols-[1fr_1.6fr]">
      <div>
        <NuxtLink
          :to="localePath('/')"
          class="inline-flex min-h-11 items-center text-xl font-bold lg:-mt-2.5"
        >Boarding Score</NuxtLink>
        <p class="mt-1 max-w-[42ch] text-muted">
          {{ $t('footer.disclaimer') }}
        </p>
      </div>
      <nav
        :aria-label="$t('footer.nav')"
        class="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3"
      >
        <div
          v-for="group in groups"
          :key="group.title"
        >
          <h2 class="font-semibold">
            {{ group.title }}
          </h2>
          <ul class="mt-1">
            <li
              v-for="link in group.links"
              :key="link.to"
            >
              <NuxtLink
                :to="localePath(link.to)"
                class="flex min-h-11 items-center py-1 leading-snug text-muted underline-offset-4 hover:text-default hover:underline aria-[current=page]:text-default aria-[current=page]:underline"
              >{{ link.name }}</NuxtLink>
            </li>
          </ul>
        </div>
      </nav>
    </div>
    <!-- The same tear line as the tickets. -->
    <div class="page flex flex-wrap items-center justify-between gap-x-6 border-t-2 border-dashed border-default py-4">
      <span>{{ $t('footer.copyright') }}</span>
      <span class="flex flex-wrap items-center gap-x-6">
        <i18n-t
          keypath="footer.credit"
          scope="global"
          tag="span"
          class="inline-flex items-center gap-x-2"
        >
          <template #site>
            <ExternalLink
              :href="author.site"
              dir="ltr"
              class="inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >fadl.info</ExternalLink>
          </template>
        </i18n-t>
        <ExternalLink
          :href="author.source"
          class="inline-flex min-h-11 items-center underline underline-offset-4"
        >{{ $t('footer.source') }}</ExternalLink>
      </span>
    </div>
  </footer>
</template>
