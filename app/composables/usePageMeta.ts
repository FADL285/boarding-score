import type { MaybeRefOrGetter } from 'vue'

/** The title, description and share image of a page. `scripts/og.mjs` draws the image after the build. */
export function usePageMeta(title: MaybeRefOrGetter<string>, description: MaybeRefOrGetter<string>, ogType: 'website' | 'article' = 'website'): void {
  const { path } = useRoute()
  const { url } = useSiteConfig()
  const address = (to: string): string => new URL(to, url).href
  const image = address(`/og${path === '/' ? '/index' : path}.png`)
  useSeoMeta({
    title,
    description,
    ogType,
    ogTitle: title,
    ogDescription: description,
    ogImage: image,
    ogImageType: 'image/png',
    ogImageWidth: 1200,
    ogImageHeight: 630,
    ogImageAlt: title,
    twitterCard: 'summary_large_image'
  })

  // Search engines read this. It repeats only what the page itself shows.
  const { t, locale } = useI18n()
  const localePath = useLocalePath()
  const site = { '@type': 'WebSite', 'name': 'Boarding Score', 'url': address('/') }
  const author = { '@type': 'Person', 'name': 'Mohamed Fadl', 'url': 'https://fadl.info/' }
  const home = localePath('/')
  const guides = localePath('/guides')
  const steps = computed(() => [
    { name: 'Boarding Score', to: home },
    ...(ogType === 'article' ? [{ name: t('guides.title'), to: guides }] : []),
    { name: toValue(title), to: path }
  ])
  const graph = computed(() => [
    ...(path === home ? [{ ...site, inLanguage: ['en', 'ar'] }] : []),
    ...(ogType === 'article' ? [{ '@type': 'Article', 'headline': toValue(title), 'description': toValue(description), 'inLanguage': locale.value, 'url': address(path), image, author, 'isPartOf': site }] : []),
    ...(path === home ? [] : [{ '@type': 'BreadcrumbList', 'itemListElement': steps.value.map((step, index) => ({ '@type': 'ListItem', 'position': index + 1, 'name': step.name, 'item': address(step.to) })) }])
  ])
  useHead({ script: [{ key: 'page-data', type: 'application/ld+json', innerHTML: () => JSON.stringify({ '@context': 'https://schema.org', '@graph': graph.value }) }] })
}
