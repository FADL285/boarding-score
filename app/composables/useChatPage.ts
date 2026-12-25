type Material = { instructions: string, data: string, links: string[] }

// Module state on purpose: only the browser changes it.
const open = ref(false)
const own = shallowRef<(() => Material) | null>(null)

/** What the chat knows about the open page. */
export function useChatPage() {
  const { t } = useI18n()

  /** For a page with more to say than its text, such as a calculator with the visitor's answers. */
  function offer(material: () => Material): void {
    onMounted(() => own.value = material)
    onUnmounted(() => {
      // The next page may already have offered its own.
      if (own.value === material) own.value = null
    })
  }

  function read(): Material {
    const material = own.value?.() ?? pageText()
    return { ...material, instructions: `${material.instructions}\n${t('askAi.style')}` }
  }

  function pageText(): Material {
    const main = document.querySelector<HTMLElement>('main')
    const links = [...main?.querySelectorAll<HTMLAnchorElement>('a[href^="https:"]') ?? []]
    const named = new Map(links.map(link => [link.href, link.innerText.trim()]))
    return {
      instructions: t('askAi.intro'),
      data: `## ${t('askAi.page')}\n${main?.innerText ?? ''}\n\n## ${t('explain.prompt.sources')}\n${[...named].map(([url, name]) => `- ${name}: ${url}`).join('\n')}`,
      links: [...named.keys()]
    }
  }

  return { open, calculator: computed(() => own.value !== null), offer, read }
}
