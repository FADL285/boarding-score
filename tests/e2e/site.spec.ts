import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

const pages = ['/', '/australia', '/ar/australia', '/canada', '/ar/canada', '/austria', '/ar/austria', '/germany', '/ar/germany', '/compare', '/ar/compare', '/dates', '/ar/dates', '/fees', '/ar/fees', '/dv', '/ar/dv', '/connect', '/ar/connect', '/guides', '/ar/guides', '/guides/australia', '/ar/guides/australia', '/guides/canada', '/ar/guides/canada', '/guides/austria', '/ar/guides/austria', '/guides/germany', '/ar/guides/germany', '/guides/job-offer-europe', '/ar/guides/job-offer-europe', '/guides/sources-and-scams', '/ar/guides/sources-and-scams', '/sources', '/ar/sources', '/terms', '/privacy', '/ar', '/ar/terms', '/ar/privacy', '/nothing-here', '/ar/nothing-here']

for (const path of pages) {
  test(`${path} works in both themes, loads nothing from outside and has no blocked script`, async ({ page, baseURL }) => {
    const problems: string[] = []
    page.on('console', (message) => {
      const expected404 = path.includes('nothing') && message.text().includes('404')
      if (['error', 'warning'].includes(message.type()) && !expected404) problems.push(message.text())
    })
    page.on('pageerror', error => problems.push(error.message))
    page.on('request', (request) => {
      if (!request.url().startsWith(baseURL!) && !request.url().startsWith('data:')) problems.push(request.url())
    })

    const response = await page.goto(path)
    expect(response?.status()).toBe(path.includes('nothing') ? 404 : 200)
    const arabic = path.startsWith('/ar')
    await expect(page.locator('html')).toHaveAttribute('lang', arabic ? 'ar' : 'en')
    await expect(page.locator('html')).toHaveAttribute('dir', arabic ? 'rtl' : 'ltr')

    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await expect(page.locator('html')).toHaveClass(new RegExp(colorScheme))
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    expect(problems).toEqual([])
  })
}

test('footer credits the author, and link icons come from this site', async ({ page, baseURL }) => {
  await page.goto('/compare')
  const credit = page.getByRole('contentinfo').getByRole('link', { name: 'fadl.info' })
  await expect(credit).toHaveAttribute('href', 'https://fadl.info/')
  await expect(page.locator('meta[name="author"]')).toHaveAttribute('content', 'Mohamed Fadl')
  await credit.scrollIntoViewIfNeeded()
  await expect.poll(() => credit.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  const addresses = await page.locator('a img').evaluateAll(images => images.map(image => (image as HTMLImageElement).src))
  expect(addresses.length).toBeGreaterThan(10)
  for (const address of addresses) expect(address.startsWith(baseURL!), address).toBe(true)
})

test('home page sends each starting point to its page', async ({ page }) => {
  for (const [name, path] of [['I do not know which country fits me', '/compare'], ['I have a job offer in Europe, or I am looking for one', '/guides/job-offer-europe'], ['Someone promised me a visa or a job for money', '/guides/sources-and-scams']] as const) {
    await page.goto('/')
    await page.getByRole('link', { name }).click()
    await expect(page).toHaveURL(new RegExp(`${path}$`))
  }
})

test('theme choice survives a reload, and undoing it follows the system again', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Switch to dark theme' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByRole('button', { name: 'Switch to light theme' }).click()
  await expect(page.locator('html')).toHaveClass(/light/)
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveClass(/dark/)
})

test('addresses have no trailing slash', async ({ page }) => {
  await page.goto('/privacy/')
  await expect(page).toHaveURL(/\/privacy$/)
})

test('language link opens the same page in the other language', async ({ page }) => {
  await page.goto('/privacy')
  await page.getByRole('link', { name: 'العربية' }).click()
  await expect(page).toHaveURL(/\/ar\/privacy$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الخصوصية')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
})

test('an injected inline script is blocked', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const script = document.createElement('script')
    script.textContent = 'window.injected = true'
    document.head.append(script)
  })
  expect(await page.evaluate(() => 'injected' in window)).toBe(false)
})

test('guides open from the home page, show the rule values and lead to the calculator', async ({ page }) => {
  await page.goto('/ar')
  await page.getByRole('link', { name: 'الأدلة' }).first().click()
  await page.getByRole('link', { name: 'كيف يعمل نظام النقاط في أستراليا' }).click()
  await expect(page.getByText('حد النجاح هو 65')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'حد النجاح: غير مؤكد' })).toBeVisible()
  await page.getByRole('link', { name: 'افتح الحاسبة' }).click()
  await expect(page).toHaveURL(/\/ar\/australia$/)
})

test('every page has its own share image, title and description', async ({ page, request }) => {
  const seen = new Set<string>()
  for (const path of pages.filter(path => !path.includes('nothing'))) {
    const html = await (await request.get(path)).text()
    const image = new URL(/property="og:image" content="([^"]+)"/.exec(html)![1]!).pathname
    const response = await request.get(image)
    expect(response.headers()['content-type'], image).toBe('image/png')
    seen.add(image)
  }
  expect(seen.size).toBe(pages.length - 2)

  await page.goto('/ar/canada')
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', await page.locator('h1').innerText())
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/ar\/canada$/)
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute('href', /[^r]\/canada$/)
})

test('a value nobody checked for 90 days carries a warning', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-24')
  await page.goto('/fees')
  await expect(page.getByText('Not checked for over 90 days').first()).toBeHidden()
  await page.clock.setFixedTime('2126-01-01')
  await page.reload()
  await expect(page.getByText('Not checked for over 90 days').first()).toBeVisible()
})

test.describe('a visitor whose browser is in Arabic', () => {
  test.use({ locale: 'ar-EG' })

  test('is offered the Arabic site once, and never moved to it', async ({ page }) => {
    await page.goto('/')
    const offer = page.getByRole('complementary', { name: 'العربية' })
    await expect(offer).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await expect(page).toHaveURL('/')
    await offer.getByRole('button', { name: 'إغلاق' }).click()
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(offer).toBeHidden()

    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await offer.getByRole('link').click()
    await expect(page).toHaveURL('/ar')
    await expect(offer).toBeHidden()
  })
})

test('an unknown guide is a missing page', async ({ page }) => {
  expect((await page.goto('/guides/nothing-here'))?.status()).toBe(404)
})

test('the menu stays in two rows on the smallest phones, in both languages', async ({ page }) => {
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: 640 })
    for (const path of ['/', '/ar']) {
      await page.goto(path)
      await page.evaluate(() => document.fonts.ready)
      expect((await page.locator('header').boundingBox())!.height, `${path} at ${width}px`).toBeLessThan(120)
    }
  }
})

test('search engines get the page data in the HTML itself, and the texts are asked for early', async ({ request }) => {
  for (const [path, heading] of [['/guides/australia', 'How Australia\'s points test works'], ['/ar/guides/australia', '']] as const) {
    const html = await (await request.get(path)).text()
    const data = JSON.parse(/<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/s.exec(html)![1]!)
    const [article, trail] = data['@graph']
    expect(article['@type']).toBe('Article')
    if (heading) expect(article.headline).toBe(heading)
    expect(article.inLanguage).toBe(path.startsWith('/ar') ? 'ar' : 'en')
    expect(trail.itemListElement).toHaveLength(3)
    expect(html).toMatch(new RegExp(`rel="preload" as="fetch"[^>]*/${article.inLanguage}/messages.json`))
    expect(html).not.toMatch(/rel="?prefetch"?[^>]*\.png/)
  }
})

test('no menu cuts its text, on phones or beside the ticket', async ({ page }) => {
  for (const width of [320, 390, 480, 1024]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/ar/canada')
    await page.evaluate(() => document.fonts.ready)
    const cut = await page.locator('select').evaluateAll(menus => menus.filter((menu) => {
      const style = getComputedStyle(menu)
      const pen = document.createElement('canvas').getContext('2d')!
      pen.font = style.font
      const text = Math.max(...[...(menu as HTMLSelectElement).options].map(option => pen.measureText(option.text).width))
      // About 22 pixels go to the arrow.
      return text + 22 > menu.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
    }).length)
    expect(cut, `${width} pixels wide`).toBe(0)
  }
})

test('the language menus show the right level before any script runs', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/canada')
  await expect(page.locator('main form select').first()).toHaveValue('8')
  await context.close()
})

test('no tall column leaves an empty space under the introduction', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  for (const [path, next] of [['/dv', 'Who can enter'], ['/ar/dv', 'من يمكنه التقديم'], ['/connect', 'Delete everything'], ['/ar/connect', 'احذف كل شيء']] as const) {
    await page.goto(path)
    const lead = (await page.locator('h1 + p').boundingBox())!
    const heading = (await page.getByRole('heading', { name: next, exact: true }).boundingBox())!
    const gap = heading.y - lead.y - lead.height
    expect(gap, path).toBeGreaterThan(0)
    expect(gap, path).toBeLessThan(90)
  }
})

test('AI agents find their files with the right types, and pages point to them', async ({ request }) => {
  const types = { '/llms.txt': 'text/plain', '/fees.md': 'text/markdown', '/ar/guides/canada.md': 'text/markdown', '/.well-known/ai-catalog.json': 'application/ai-catalog+json', '/.well-known/ard.json': 'application/ai-catalog+json', '/mcp-server-card.json': 'application/mcp-server-card+json' }
  for (const [path, type] of Object.entries(types)) {
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    expect(response.headers()['content-type'], path).toMatch(type)
    expect(response.headers()['x-robots-tag'], path).toBe(path.endsWith('.md') ? 'noindex' : undefined)
  }
  // Each link in llms.txt opens. The address in it is the one the build was made for.
  const links = [...(await (await request.get('/llms.txt')).text()).matchAll(/\]\((https?:[^)]+)\)/g)].map(([, link]) => new URL(link!)).filter(({ hostname }) => hostname !== 'github.com')
  expect(links.length).toBeGreaterThan(20)
  for (const { pathname } of links) expect((await request.get(pathname)).status(), pathname).toBe(200)

  const page = await request.get('/ar/fees')
  expect(page.headers().link).toContain('</llms.txt>; rel="describedby"')
  expect(page.headers()['x-robots-tag']).toBeUndefined()
  expect(await page.text()).toMatch(/<link[^>]*type="?text\/markdown"?[^>]*href="[^"]*\/ar\/fees\.md"/)
})
