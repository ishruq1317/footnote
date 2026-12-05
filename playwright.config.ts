import { defineConfig, devices } from '@playwright/test'

// End-to-end tests run against the production build (`npm run build` first), on 4317 so a
// preview of another project on the default 4173 is never reused by mistake.
// Tests that need the backend skip themselves when VITE_SUPABASE_URL is not set.
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4317',
    trace: 'retain-on-failure',
    locale: 'en-GB',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite preview --port 4317 --strictPort',
    url: 'http://localhost:4317',
    reuseExistingServer: !process.env.CI,
  },
})
