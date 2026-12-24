import type { MaybeRefOrGetter } from 'vue'

/** The title, description and share image of a page. `scripts/og.mjs` draws the image after the build. */
export function usePageMeta(title: MaybeRefOrGetter<string>, description: MaybeRefOrGetter<string>, ogType: 'website' | 'article' = 'website'): void {
  const { path } = useRoute()
  const image = new URL(`/og${path === '/' ? '/index' : path}.png`, useSiteConfig().url).href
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
}
