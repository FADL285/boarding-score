/** The only things an AI reply can become on the page. Anything else stays plain text. */
export type Inline = { kind: 'text' | 'bold', text: string } | { kind: 'link', text: string, url: string }
export type Block = { kind: 'paragraph', content: Inline[] } | { kind: 'list', ordered: boolean, start?: number, items: Inline[][] }

// An image comes first, so that it stays text and is not read as a link. A label holds no bracket, or a long row of them would be read again from each one.
const inlinePattern = /!\[[^[\]]*\]\([^)]*\)|\*\*\*(.+?)\*\*\*|\*\*(.+?)\*\*|\[([^[\]]+)\]\((\S+?)\)|(https?:\/\/[^\s<>()]+)|\*(?![\s*])([^*]+?)\*|`([^`]+)`/g

/** The source we gave the model, or nothing. Models often drop the slash at the end of an address. */
const known = (url: string, allowed: Set<string>): string | undefined => [url, `${url}/`].find(address => allowed.has(address))

const bolder = (parts: Inline[]): Inline[] => parts.map(part => part.kind === 'text' ? { ...part, kind: 'bold' } : part)

/** A link works only if it is one of the sources we gave the model. */
function inline(text: string, allowed: Set<string>): Inline[] {
  const parts: Inline[] = []
  let end = 0
  const add = (item: Inline): void => {
    if (item.text) parts.push(item)
  }
  for (const match of text.matchAll(inlinePattern)) {
    const [whole, both, strong, label, target, bare, slanted, code] = match
    if (whole.startsWith('![')) continue
    add({ kind: 'text', text: text.slice(end, match.index) })
    end = match.index + whole.length
    const bold = both ?? strong
    if (bold) {
      bolder(inline(bold, allowed)).forEach(add)
    } else if (label && target) {
      const url = known(target, allowed)
      const text = inline(label, new Set()).map(part => part.text).join('')
      add(url ? { kind: 'link', text, url } : { kind: 'text', text })
    } else if (bare) {
      const text = allowed.has(bare) ? bare : bare.replace(/(?<![.,;:!?،؛؟])[.,;:!?،؛؟]+$/, '')
      const url = known(text, allowed)
      add(url ? { kind: 'link', text, url } : { kind: 'text', text })
      add({ kind: 'text', text: bare.slice(text.length) })
    } else if (slanted) {
      // The marks go and the words stay.
      inline(slanted, allowed).forEach(add)
    } else {
      add({ kind: 'text', text: code ?? '' })
    }
  }
  add({ kind: 'text', text: text.slice(end) })
  return parts
}

export function parseReply(reply: string, links: string[]): Block[] {
  const allowed = new Set(links)
  const blocks: Block[] = []
  let open = false
  let divided = false
  for (const raw of reply.split('\n')) {
    const line = raw.trim()
    const item = /^(?:[-*•]|(\d+)[.)])\s+(.+)$/.exec(line)
    const last = blocks.at(-1)
    // A divider line has nothing to say in a small window.
    if (!line || /^([-*_])(?:\s*\1){2,}$/.test(line)) {
      open = false
      divided ||= line !== ''
    } else if (item) {
      const ordered = item[1] !== undefined
      const content = inline(item[2]!, allowed)
      if (!divided && last?.kind === 'list' && last.ordered === ordered) last.items.push(content)
      else blocks.push({ kind: 'list', ordered, ...(ordered && { start: Number(item[1]) }), items: [content] })
      open = divided = false
    } else {
      const heading = /^#{1,6}\s+(.+)$/.exec(line)
      const content: Inline[] = heading ? bolder(inline(heading[1]!, allowed)) : inline(line, allowed)
      if (open && !heading && last?.kind === 'paragraph') last.content.push({ kind: 'text', text: ' ' }, ...content)
      else blocks.push({ kind: 'paragraph', content })
      open = !heading
      divided = false
    }
  }
  return blocks
}
