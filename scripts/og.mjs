// @env node
// Draws the share image of every built page in a real browser, because Arabic letters must join correctly.
import { globSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { chromium } from '@playwright/test'

const out = '.output/public'
const fonts = 'node_modules/@fontsource-variable/alexandria/files'
const font = script => `url(data:font/woff2;base64,${readFileSync(join(fonts, `alexandria-${script}-wght-normal.woff2`), 'base64')})`

const css = `
  @font-face { font-family: Latin; src: ${font('latin')}; font-weight: 100 900 }
  @font-face { font-family: Arabic; src: ${font('arabic')}; font-weight: 100 900 }
  body { margin: 0; width: 1200px; height: 630px; box-sizing: border-box; padding: 72px 80px; display: flex; flex-direction: column; font-family: Latin, Arabic; color: #eefafa; background: #0c4a54 }
  h1 { margin: 0; font-size: 66px; line-height: 1.25; font-weight: 650; text-wrap: balance }
  p { margin: 28px 0 0; font-size: 31px; line-height: 1.5; padding-bottom: 8px; color: #a9cdd1; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden }
  :lang(ar) h1 { line-height: 1.45 }
  footer { margin-top: auto; display: flex; align-items: center; gap: 24px; font-size: 34px; font-weight: 700 }
  svg { width: 72px; height: 72px }
`
const logo = readFileSync('public/favicon.svg', 'utf8')

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
let count = 0
for (const file of globSync('**/*.html', { cwd: out })) {
  const html = readFileSync(join(out, file), 'utf8')
  const image = /property="og:image" content="([^"]+)"/.exec(html)?.[1]
  if (!image) continue
  const language = /<html[^>]*\blang="(\w+)/.exec(html)[1]
  const title = /property="og:title" content="([^"]*)"/.exec(html)[1]
  const lead = /property="og:description" content="([^"]*)"/.exec(html)[1]
  // The text comes from the page's own attributes, so it is already escaped.
  await page.setContent(`<html lang="${language}" dir="${language === 'ar' ? 'rtl' : 'ltr'}"><style>${css}</style><h1>${title}</h1><p>${lead}</p><footer>${logo}<bdi>Boarding Score</bdi></footer></html>`)
  await page.evaluate(() => document.fonts.ready)
  if (await page.evaluate(() => document.documentElement.scrollHeight > innerHeight)) throw new Error(`The share image of ${file} does not fit.`)
  // A machine without fonts draws the image with no text and reports no error.
  if (await page.evaluate(() => [...document.querySelectorAll('h1, p, bdi')].some((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    return !range.getBoundingClientRect().width
  }))) throw new Error(`The share image of ${file} has no text.`)
  const path = join(out, new URL(image).pathname)
  mkdirSync(dirname(path), { recursive: true })
  await page.screenshot({ path })
  count++
}
await browser.close()
if (!count) throw new Error('No page names a share image.')
console.log(`Drew ${count} share images`)
