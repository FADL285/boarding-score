import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://localhost:8787'

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL },
  projects: [
    { name: 'phone', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }
  ],
  // The real static host, so headers and 404 pages are tested as they ship.
  webServer: { command: 'pnpm preview --port 8787', url: baseURL, env: { WRANGLER_HIDE_BANNER: 'true' }, reuseExistingServer: !process.env.CI }
})
