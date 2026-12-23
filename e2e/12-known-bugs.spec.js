import { test, expect } from './helpers/fixtures.js'
import { loadRun } from './helpers/run.js'
import { shot } from './helpers/shot.js'
import { go } from './helpers/ui.js'

const FLOW = '12-known-bugs'

// Each test here documents a defect found during the run (see docs/qa/E2E-RESULTS.md). They are marked
// test.fail, so the suite stays green while the bug exists and turns red the day it is fixed:
// then change test.fail(...) to a normal test.
test.describe('Known bugs (expected to fail until fixed)', () => {
  // QA-08 (fixed): kept as a regression check.
  test('QA-08 employee list: searching by full name ("First Last") finds the person', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await go(page, '/employees')
    const searched = page.waitForResponse((r) => r.url().includes('/api/employees') && r.url().includes('search='))
    await page.getByPlaceholder('Search by name, employee code or email').fill(people.emp1.name)
    await searched
    await shot(page, FLOW, 'QA-08-full-name-search')
    await expect(page.getByText(people.emp1.name).first()).toBeVisible({ timeout: 5000 })
  })
})
