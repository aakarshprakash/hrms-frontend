import { expect } from '@playwright/test'

/** The app's dropdowns are custom comboboxes (not <select>): open it, optionally search, click the option. */
export async function pick(scope, label, option, { exact = false } = {}) {
  const page = scope.page ? scope.page() : scope
  const combo = typeof label === 'string' ? scope.getByRole('combobox', { name: label }) : label
  await combo.click()
  const search = page.getByLabel('Search options')
  if (await search.isVisible().catch(() => false)) await search.fill(String(option))
  await page.getByRole('option', { name: option, exact }).first().click()
}

/** Unique-ish suffix for names created inside a flow. */
export const tag = () => Math.random().toString(36).slice(2, 6)

/** Click a button and wait for the matching API call to succeed. */
export async function submitAndWait(page, button, urlPart, method = 'POST') {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().includes(urlPart) && r.request().method() === method),
    button.click(),
  ])
  expect(res.status(), `${method} ${urlPart} -> ${res.status()}`).toBeLessThan(300)
  return res
}

/** Navigate and wait for the page's data calls to settle (forms with required dropdowns ignore early clicks). */
export async function go(page, url) {
  await page.goto(url)
  await page.waitForLoadState('networkidle').catch(() => {})
}

/** Some admin actions ask "Confirm it's you" (step-up). Answer it with the password if it appears. */
export async function confirmStepUp(page, password) {
  const dlg = page.getByRole('dialog', { name: /Confirm it.s you/ })
  if (await dlg.waitFor({ state: 'visible', timeout: 4000 }).then(() => true).catch(() => false)) {
    await dlg.getByLabel('Password').fill(password)
    await dlg.getByRole('button', { name: 'Confirm' }).click()
    await dlg.waitFor({ state: 'hidden' })
  }
}

/** Answer a ConfirmDialog (role=alertdialog) by its confirm button label. */
export async function confirmDialog(page, label) {
  await page.getByRole('alertdialog').getByRole('button', { name: label, exact: true }).click()
}

/** Call the app's own API from a signed-in page (uses the session token). For test set-up only, never for the thing under test. */
export async function api(page, method, path, body) {
  if (page.url() === 'about:blank') await go(page, '/')
  return page.evaluate(async ([m, p, b]) => {
    const token = JSON.parse(localStorage.getItem('hrms-auth')).state.token
    const r = await fetch('/api/' + p, {
      method: m,
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: b ? JSON.stringify(b) : undefined,
    })
    return { status: r.status, json: await r.json().catch(() => null) }
  }, [method, path, body])
}
