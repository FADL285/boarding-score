import type { GuideId, GuideLanguage } from '~~/lib/guides'
import { fillGuide, splitGuide } from '~~/lib/guides'

declare global {
  interface ImportMeta {
    /** Vite fills this in. Its own types cannot be loaded from here with pnpm. */
    glob: (pattern: string, options: { query: string, import: string }) => Record<string, () => Promise<string>>
  }
}

const files = import.meta.glob('../../content/guides/*/*.md', { query: '?raw', import: 'default' })

export async function readGuide(id: GuideId, language: GuideLanguage): Promise<ReturnType<typeof splitGuide>> {
  return splitGuide(fillGuide(await files[`../../content/guides/${language}/${id}.md`]!(), id, language))
}
