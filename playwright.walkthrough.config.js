import { defineConfig, devices } from '@playwright/test'

// Walkthrough specs (e2e/walkthrough/<part>.spec.js) record every step of a journey with a screenshot;
// e2e/walkthrough/build-pdf.mjs turns them into docs/qa/Employee-Lifecycle-Walkthrough.pdf.
// Run one part: QA_PART=hr npx playwright test -c playwright.walkthrough.config.js e2e/walkthrough/hr.spec.js
// Run all and build the PDF: npm run walkthrough
export default defineConfig({
  testDir: './e2e/walkthrough',
  testMatch: /\.spec\.js$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 300_000,
  expect: { timeout: 15_000 },
  reporter: [['list']],
  // One folder per part: Playwright empties its outputDir at start, and parts may run at the same time.
  outputDir: `../docs/qa/walkthrough/.results/${process.env.QA_PART || process.pid}`,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: process.env.E2E_BASE_URL || 'http://127.0.0.1:5173',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'off',
    video: 'off',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
})
