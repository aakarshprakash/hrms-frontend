import { test as base, expect } from '@playwright/test'
import { openAs } from './auth.js'

/**
 * `as('hr')` -> { page, context, person }: a page signed in as that QA person (session cached).
 * Contexts are closed after each test. `opts` can set a viewport for the phone flow.
 */
export const test = base.extend({
  as: async ({ browser }, use) => {
    const opened = []
    // eslint-disable-next-line react-hooks/rules-of-hooks -- Playwright fixture callback, not a React hook
    await use(async (key, opts) => {
      const s = await openAs(browser, key, opts)
      opened.push(s)
      return s
    })
    await Promise.all(opened.map((s) => s.context.close()))
  },
})
export { expect }
