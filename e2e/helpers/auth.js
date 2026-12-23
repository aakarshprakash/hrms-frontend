import fs from 'node:fs'
import path from 'node:path'
import { expect } from '@playwright/test'
import { STATE_DIR, loadRun } from './run.js'

export const TEMP_PASSWORD = 'QaTemp#2026a1' // temporary password given when HR creates a login

/** Sign in through the real login form. Handles the forced "set your own password" screen. */
export async function login(page, email, password, { newPassword } = {}) {
  await page.goto('/login')
  await page.getByPlaceholder('you@company.com').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: /^Sign in/ }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 })
  if (page.url().includes('/change-password')) {
    const next = newPassword ?? loadRun().password
    await page.getByLabel('Current password').fill(password)
    await page.getByLabel(/^New password/).fill(next)
    await page.getByLabel('Confirm new password').fill(next)
    await page.getByRole('button', { name: 'Update password' }).click()
    await page.waitForURL((u) => !u.pathname.includes('/change-password'), { timeout: 30_000 })
  }
}

/**
 * A browser context signed in as one of the QA people (admin, hr, manager, emp1, emp2).
 * The session is cached in e2e/.state so a flow does not log in again (login is rate limited:
 * 5/min and 20/hour per account). The first sign-in of a created user uses the temporary password.
 */
export async function openAs(browser, key, contextOptions = {}) {
  const run = loadRun()
  const person = run.people[key]
  const file = path.join(STATE_DIR, `auth-${run.stamp}-${key}.json`)
  const base = { ...contextOptions }
  if (fs.existsSync(file)) {
    const context = await browser.newContext({ ...base, storageState: file })
    const page = await context.newPage()
    await page.goto('/dashboard')
    if (!page.url().includes('/login')) return { context, page, person }
    await context.close()
  }
  const context = await browser.newContext(base)
  const page = await context.newPage()
  const first = person.password ? person.password : person.firstPassword
  await login(page, person.email, first ?? run.password)
  await context.storageState({ path: file })
  return { context, page, person }
}

/** Open a page in the signed-in app and check it did not bounce to login or an error page. */
export async function visit(page, url, heading) {
  await page.goto(url)
  await expect(page).not.toHaveURL(/\/login/)
  if (heading) await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible()
}

/** Remember a created person's first (temporary) password so openAs() can sign in the first time. */
export function rememberLogin(saveRun, loadRunFn, key, password = TEMP_PASSWORD) {
  const run = loadRunFn()
  run.people[key].firstPassword = password
  saveRun({ people: run.people })
}
