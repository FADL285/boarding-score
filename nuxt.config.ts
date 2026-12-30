import { agentFiles, markdownPages } from './lib/site-pages'

const indexable = process.env.NUXT_SITE_INDEXABLE === 'true'
const siteUrl = process.env.NUXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
if (indexable && !process.env.NUXT_PUBLIC_SITE_URL) throw new Error('Set NUXT_PUBLIC_SITE_URL before letting search engines in.')
// A launch build offers a company only after a real key has been tested from the public address. NUXT_PUBLIC_AI_PROVIDERS names them.
const aiProviders = process.env.NUXT_PUBLIC_AI_PROVIDERS ?? (indexable ? '' : 'openrouter,openai,anthropic,gemini')

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@nuxt/ui',
    '@nuxtjs/i18n',
    '@nuxtjs/sitemap',
    '@nuxtjs/robots'
  ],

  // Browsers keep these files for a year, and a script can keep its name while the style sheet it loads gets a new one.
  // A folder for each build stops a returning visitor from loading last week's styles over today's.
  $production: { app: { buildAssetsDir: `/_nuxt/${Date.now().toString(36)}/` } },

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  // Search engines are allowed only when the launch build sets NUXT_SITE_INDEXABLE.
  site: {
    url: siteUrl,
    name: 'Boarding Score',
    indexable
  },

  // Fonts and icons are served from our own address only.
  ui: {
    fonts: false,
    eslint: {
      rules: {
        'no-unknown-classes': 'error',
        'no-conflicting-classes': 'error',
        'no-palette-colors': 'error'
      }
    }
  },

  runtimeConfig: { public: { aiProviders, browserModel: !indexable } },

  compatibilityDate: '2026-12-23',

  nitro: {
    // On Cloudflare's build machine Nitro would otherwise pick its own Cloudflare preset, which writes to dist and adds its own _headers.
    preset: 'static',
    serverAssets: [{ baseName: 'guides', dir: '../content/guides' }],
    // Pages adds a trailing slash to the address of a folder, and our links have none.
    // Nuxt also writes empty pages for apps without files. Its 404.html could replace ours, depending on which was written last.
    prerender: { ignore: [/^\/(200|404)\.html$/], autoSubfolderIndex: false, crawlLinks: true, failOnError: true, routes: ['/', '/ar', '/404', '/ar/404', '/openrouter', ...agentFiles, ...markdownPages.map(({ path }) => path)] }
  },

  hooks: {
    // Every page would otherwise fetch the icons of all the sites we link to, in case the visitor opens another page.
    // Cloudflare refuses the same early request for scripts with a 503. Links still load their page's files early.
    'build:manifest': (manifest) => {
      for (const file of Object.values(manifest)) {
        file.prefetch = false
      }
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  i18n: {
    baseUrl: siteUrl,
    strategy: 'prefix_except_default',
    defaultLocale: 'en',
    detectBrowserLanguage: false,
    locales: [
      { code: 'en', language: 'en', name: 'English', dir: 'ltr', file: 'en.json' },
      { code: 'ar', language: 'ar', name: 'العربية', dir: 'rtl', file: 'ar.json' }
    ]
  },

  icon: {
    provider: 'none',
    fallbackToApi: false,
    clientBundle: { scan: true }
  },

  sitemap: { zeroRuntime: true, exclude: ['/404', '/ar/404', '/openrouter', ...(aiProviders ? [] : ['/connect', '/ar/connect'])] }
})
