import { describe, expect, it } from 'vitest'
import { parseReply } from '../lib/reply'

const source = 'https://www.canada.ca/en/page.html'
const parse = (text: string) => parseReply(text, [source])

describe('parseReply', () => {
  it('keeps a link inside bold or italics', () => {
    for (const reply of ['*[Official](https://a.example/)*', '**[Official](https://a.example/)**']) {
      expect(parseReply(reply, ['https://a.example/'])).toEqual([{ kind: 'paragraph', content: [{ kind: 'link', text: 'Official', url: 'https://a.example/' }] }])
    }
  })

  it('drops the marks of italics and code, and leaves a lone star', () => {
    const [block] = parseReply('*Note: ask* `CRS`, 2 * 3 * 4', [])
    expect(block?.kind === 'paragraph' && block.content.map(part => part.text).join('')).toBe('Note: ask CRS, 2 * 3 * 4')
  })

  it('reads paragraphs, bold, headings and both kinds of list', () => {
    expect(parse('## Your **score**\nOne\ntwo **three**\n\n- a\n- **b**\n\n1. c\n2) d')).toMatchSnapshot()
  })

  it('links only to an exact source', () => {
    expect(parse(`See [the rules](${source}).`)[0]).toEqual({ kind: 'paragraph', content: [{ kind: 'text', text: 'See ' }, { kind: 'link', text: 'the rules', url: source }, { kind: 'text', text: '.' }] })
    expect(parse(`See ${source}.`)[0]).toMatchObject({ content: [{}, { kind: 'link', url: source }, { text: '.' }] })
    for (const other of [`${source}?a=1`, `${source}/x`, 'https://www.canada.ca.evil.example/', 'javascript:alert(1)']) {
      expect(JSON.stringify(parse(`[go](${other}) ${other}`))).not.toContain('"link"')
    }
  })

  it('keeps the number of a step when something stands between the steps', () => {
    const blocks = parse('1. One\n   - detail\n2. Two\n\nA note\n\n3. Three\n4. Four')
    expect(blocks.map(block => block.kind === 'list' && block.start)).toEqual([1, undefined, 2, false, 3])
  })

  it('reads the marks inside a heading, a link label and bold italics', () => {
    const bold = (text: string) => ({ kind: 'bold', text })
    expect(parse(`## See [Fees](${source})`)).toEqual([{ kind: 'paragraph', content: [bold('See '), { kind: 'link', text: 'Fees', url: source }] }])
    expect(parse('### `CRS` *score*')).toEqual([{ kind: 'paragraph', content: [bold('CRS'), bold(' '), bold('score')] }])
    expect(parse(`[**Fees**](${source})`)).toEqual([{ kind: 'paragraph', content: [{ kind: 'link', text: 'Fees', url: source }] }])
    expect(parse('***Both***')).toEqual([{ kind: 'paragraph', content: [bold('Both')] }])
  })

  it('keeps bold and italic words apart when they touch', () => {
    const bold = (text: string) => ({ kind: 'bold', text })
    expect(parse('**A***B*')).toEqual([{ kind: 'paragraph', content: [bold('A'), { kind: 'text', text: 'B' }] }])
    expect(parse('**A****B**')).toEqual([{ kind: 'paragraph', content: [bold('A'), bold('B')] }])
  })

  it('starts a new list after a divider', () => {
    expect(parse('1. One\n---\n5. Five').map(block => block.kind === 'list' && block.start)).toEqual([1, 5])
  })

  it('reads broken replies of any length, quickly', () => {
    const started = performance.now()
    for (const mark of ['*', '[', '![', '`', '_', '**a', '***a ']) for (const start of ['', '## ', '- ']) parse(`${start}${mark.repeat(30_000)}x`)
    parse(`https://a.example/${'.'.repeat(60_000)}x`)
    expect(performance.now() - started).toBeLessThan(2000)
  })

  it('drops divider lines', () => {
    for (const line of ['***', '---', '* * *', '___']) expect(parse(`One\n${line}\nTwo`)).toEqual([{ kind: 'paragraph', content: [{ kind: 'text', text: 'One' }] }, { kind: 'paragraph', content: [{ kind: 'text', text: 'Two' }] }])
  })

  it('links to a source written without its last slash', () => {
    for (const reply of ['[fadl.info](https://fadl.info)', 'https://fadl.info']) expect(parseReply(reply, ['https://fadl.info/'])[0]).toMatchObject({ content: [{ kind: 'link', url: 'https://fadl.info/' }] })
  })

  it('leaves HTML and images as text', () => {
    const blocks = parse(`<img src=x onerror=alert(1)> ![x](https://evil.example/a.png) ![y](${source})`)
    expect(blocks).toHaveLength(1)
    expect(JSON.stringify(blocks)).not.toContain('"link"')
    expect(JSON.stringify(blocks)).toContain('<img src=x')
    expect(JSON.stringify(blocks)).toContain(`![y](${source})`)
  })
})
