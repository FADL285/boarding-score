import type { GuideId, GuideLanguage } from '~~/lib/guides'
import { fillGuide, splitGuide } from '~~/lib/guides'

export async function readGuide(id: GuideId, language: GuideLanguage): Promise<ReturnType<typeof splitGuide>> {
  const file: { default: string } = await import(`../../content/guides/${language}/${id}.md?raw`)
  return splitGuide(fillGuide(file.default, id, language))
}
