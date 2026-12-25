/** The only things an AI reply can become on the page. Anything else stays plain text. */
export type Inline = { kind: 'text' | 'bold', text: string } | { kind: 'link', text: string, url: string }
export type Block = { kind: 'paragraph', content: Inline[] } | { kind: 'list', ordered: boolean, items: Inline[][] }

// An image comes first, so that it stays text and is not read as a link.
const inlinePattern = /!\[[^\]]*\]\([^)]*\)|\*\*(.+?)\*\*|\[([^\]]+)\]\((\S+?)\)|(https?:\/\/[^\s<>()]+)|\*(?![\s*])([^*]+?)\*|`([^`]+)`/g

/** A link works only if it is exactly one of the sources we gave the model. */
function inline(text: string, allowed: Set<string>): Inline[] {
  const parts: Inline[] = []
  let end = 0
  const add = (item: Inline): void => {
    if (item.text) parts.push(item)
  }
  for (const match of text.matchAll(inlinePattern)) {
    const [whole, bold, label, target, bare, slanted, code] = match
    if (whole.startsWith('![')) continue
    add({ kind: 'text', text: text.slice(end, match.index) })
    end = match.index + whole.length
    if (bold) {
      inline(bold, allowed).forEach(part => add(part.kind === 'text' ? { ...part, kind: 'bold' } : part))
    } else if (label && target) {
      add(allowed.has(target) ? { kind: 'link', text: label, url: target } : { kind: 'text', text: label })
    } else if (bare) {
      const url = allowed.has(bare) ? bare : bare.replace(/[.,;:!?،؛؟]+$/, '')
      add(allowed.has(url) ? { kind: 'link', text: url, url } : { kind: 'text', text: url })
      add({ kind: 'text', text: bare.slice(url.length) })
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
  for (const raw of reply.split('\n')) {
    const line = raw.trim()
    const item = /^(?:[-*•]|(\d+)[.)])\s+(.+)$/.exec(line)
    const last = blocks.at(-1)
    if (!line) {
      open = false
    } else if (item) {
      const ordered = item[1] !== undefined
      const content = inline(item[2]!, allowed)
      if (last?.kind === 'list' && last.ordered === ordered) last.items.push(content)
      else blocks.push({ kind: 'list', ordered, items: [content] })
      open = false
    } else {
      const heading = /^#{1,6}\s+(.+)$/.exec(line)
      const content: Inline[] = heading ? [{ kind: 'bold', text: heading[1]!.replaceAll('**', '') }] : inline(line, allowed)
      if (open && !heading && last?.kind === 'paragraph') last.content.push({ kind: 'text', text: ' ' }, ...content)
      else blocks.push({ kind: 'paragraph', content })
      open = !heading
    }
  }
  return blocks
}
