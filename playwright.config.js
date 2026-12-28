import { defineConfig, devices } from '@playwright/test'

// PeopleNex end-to-end suite. See docs/qa/E2E-RUNBOOK.md.
// Flows share one company created by 01-signup-setup, so they run serially, in file order.
export default defineConfig({
  testDir: './e2e',
  testMatch: /\d\d-.*\.spec\.js/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { outputFolder: '../docs/qa/report', open: 'never' }]],
  outputDir: '../docs/qa/test-results',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    { name: 'desktop', testIgnore: /mobile/, use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    // 390x844 phone viewport (Chromium engine so one browser install covers everything).
    { name: 'mobile', testMatch: /mobile/, use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
})
