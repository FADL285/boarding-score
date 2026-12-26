// @env browser

/** Controls do nothing for a reader. `data-not-sent` marks what must stay in the browser or is said better elsewhere. With the value `birth` it gives away a birth date, so a selection must not hold it either. */
const skipped = 'button, svg, img, script, style, textarea, input, [data-not-sent], [aria-hidden="true"], [role="status"], [aria-live]'

const clean = (text: string): string => text.replace(/[\u2066-\u2069]/g, '').replace(/[^\S\n]+/g, ' ').replace(/ ?\n[\s]*/g, '\n').trim()
const oneLine = (text: string): string => clean(text).split('\n').join(': ')

/** The page as a reader sees it, with the chosen answer of each question. A birth date is an input, so it never gets in. */
export function pageText(node: Node, words: { yes: string, no: string }): string {
  const inside = (parent: Node): string => [...parent.childNodes].map(child => pageText(child, words)).join('')
  if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? '').replace(/\s+/g, ' ')
  if (!(node instanceof HTMLElement) || node.matches(skipped)) return ''
  // A number that is still rolling to its new value.
  if (node.dataset.value) return node.dataset.value

  const line = (text: string): string => text ? `\n${text}\n` : ''
  const input = node.matches('label') ? node.querySelector<HTMLInputElement | HTMLSelectElement>('input, select') : null
  if (input instanceof HTMLSelectElement) return line(`${oneLine([...node.childNodes].filter(child => child !== input).map(child => pageText(child, words)).join('\n'))}: ${input.selectedOptions[0]?.text ?? ''}`)
  if (input?.type === 'checkbox') return line(`${oneLine(inside(node))}: ${input.checked ? words.yes : words.no}`)
  if (input?.type === 'number') return input.value ? line(`${oneLine(inside(node))}: ${input.value}`) : ''
  if (node.matches('fieldset') && node.querySelector('input[type=radio]')) {
    const chosen = node.querySelector('input:checked')?.closest('label')
    return line(`${oneLine(inside(node.querySelector('legend')!))}: ${chosen ? oneLine(inside(chosen)) : ''}`)
  }

  if (node instanceof HTMLTableElement) {
    const cells = (row: HTMLTableRowElement): string[] => [...row.cells].filter(cell => !cell.matches(skipped)).map(cell => oneLine(inside(cell)))
    const heads = node.tHead?.rows[0] ? cells(node.tHead.rows[0]) : []
    return line([...node.rows].filter(row => row.parentElement !== node.tHead)
      .map(row => `- ${cells(row).map((text, at) => at && heads[at] ? `${heads[at]}: ${text}` : text).join('. ')}`).join('\n'))
  }
  if (node instanceof HTMLAnchorElement && node.href.startsWith('https:')) {
    // The link that reports a wrong number is for people.
    return node.pathname.endsWith('/issues/new') ? '' : `[${oneLine(inside(node))}](${node.href}) `
  }
  if (/^H[1-6]$/.test(node.tagName)) return line(`\n${'#'.repeat(Number(node.tagName[1]) + 1)} ${oneLine(inside(node))}`)
  if (node.tagName === 'LI') return line(`- ${oneLine(inside(node))}`)
  const { display } = getComputedStyle(node)
  if (display === 'none') return ''
  // A name and its value side by side.
  if (display === 'flex' && !node.querySelector('h1, h2, h3, h4, p, ul, ol, table, fieldset')) return line(oneLine([...node.childNodes].map(child => `\n${pageText(child, words)}`).join('')))
  return display.startsWith('inline') || display === 'contents' ? inside(node) : `\n${inside(node)}\n`
}

type Words = { yes: string, no: string }
type PageText = { title: string, text: string, links: string[] }

export function mainText(main: HTMLElement | null, words: Words): PageText {
  return {
    title: main?.querySelector('h1')?.textContent?.trim() ?? '',
    text: main ? clean(pageText(main, words)) : '',
    links: [...main?.querySelectorAll<HTMLAnchorElement>('a[href^="https:"]') ?? []].filter(link => !link.closest(skipped)).map(link => link.href)
  }
}

/** Another page of this site, as it was built. */
export async function readPage(path: string, words: Words): Promise<PageText> {
  const response = await fetch(path, { signal: AbortSignal.timeout(10_000) })
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  const main = new DOMParser().parseFromString(await response.text(), 'text/html').querySelector('main')
  if (!main) throw new Error(`${path} has no text`)
  main.querySelectorAll('img, script').forEach(node => node.remove())
  // Only inside the document does the browser know which parts stand on their own line.
  const place = document.createElement('div')
  place.hidden = true
  place.append(document.importNode(main, true))
  document.body.append(place)
  try {
    return mainText(place.querySelector('main'), words)
  } finally {
    place.remove()
  }
}
