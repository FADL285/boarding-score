import type { MaybeRefOrGetter } from 'vue'
import { author } from '~~/lib/author'
import { markdownPages } from '~~/lib/site-pages'

/** The title, description and share image of a page. `scripts/og.mjs` draws the image after the build. */
export function usePageMeta(title: MaybeRefOrGetter<string>, description: MaybeRefOrGetter<string>, ogType: 'website' | 'article' = 'website'): void {
  const { path } = useRoute()
  const { url } = useSiteConfig()
  const address = (to: string): string => new URL(to, url).href
  const image = address(`/og${path === '/' ? '/index' : path}.png`)
  useSeoMeta({
    title,
    description,
    author: author.name,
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

  const markdown = markdownPages.find(item => item.path === `${path}.md`)
  if (markdown) useHead({ link: [{ key: 'markdown', rel: 'alternate', type: 'text/markdown', href: address(markdown.path) }] })

  // Search engines read this. It repeats only what the page itself shows.
  const { t, locale } = useI18n()
  const localePath = useLocalePath()
  const person = { '@type': 'Person', 'name': author.name, 'url': author.site, 'sameAs': [author.github] }
  const site = { '@type': 'WebSite', 'name': 'Boarding Score', 'url': address('/') }
  const home = localePath('/')
  const guides = localePath('/guides')
  const steps = computed(() => [
    { name: 'Boarding Score', to: home },
    ...(ogType === 'article' ? [{ name: t('guides.title'), to: guides }] : []),
    { name: toValue(title), to: path }
  ])
  const graph = computed(() => [
    ...(path === home ? [{ ...site, inLanguage: ['en', 'ar'], author: person }] : []),
    ...(ogType === 'article' ? [{ '@type': 'Article', 'headline': toValue(title), 'description': toValue(description), 'inLanguage': locale.value, 'url': address(path), image, 'author': person, 'isPartOf': site }] : []),
    ...(path === home ? [] : [{ '@type': 'BreadcrumbList', 'itemListElement': steps.value.map((step, index) => ({ '@type': 'ListItem', 'position': index + 1, 'name': step.name, 'item': address(step.to) })) }])
  ])
  useHead({ script: [{ key: 'page-data', type: 'application/ld+json', innerHTML: () => JSON.stringify({ '@context': 'https://schema.org', '@graph': graph.value }) }] })
}
