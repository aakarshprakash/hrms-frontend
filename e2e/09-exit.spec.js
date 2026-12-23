import { test, expect } from './helpers/fixtures.js'
import { loadRun } from './helpers/run.js'
import { shot } from './helpers/shot.js'
import { go, pick, confirmDialog, confirmStepUp } from './helpers/ui.js'
import { today, daysAgo } from './helpers/dates.js'

const FLOW = '09-exit'

test.describe('Flow 9: exit and full-and-final settlement (employee 2)', () => {
  test('9.1 HR initiates the exit', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await go(page, `/employees/${people.emp2.employeeId}`)
    await page.getByRole('button', { name: 'Initiate exit' }).click()
    const dlg = page.getByRole('dialog', { name: /^Initiate exit/ })
    await pick(dlg, 'Exit type', 'Resignation')
    await dlg.locator('input[type=date]').first().fill(daysAgo(7))
    await dlg.locator('input[type=date]').nth(1).fill(today())
    await dlg.getByLabel('Reason').fill('QA: moving to another city')
    await shot(page, FLOW, 'initiate-exit-form')
    await dlg.getByRole('button', { name: 'Initiate exit' }).click()
    await expect(dlg).toBeHidden()
    await page.getByRole('main').getByRole('button', { name: /Exit/ }).first().click()
    await expect(page.getByText('Full & final worksheet')).toBeVisible()
    await shot(page, FLOW, 'fnf-worksheet')
  })

  test('9.2 HR adds a manual line to the settlement and submits it for approval', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await go(page, `/employees/${people.emp2.employeeId}`)
    await page.getByRole('main').getByRole('button', { name: /Exit/ }).first().click()
    await page.getByRole('button', { name: 'Add line' }).click()
    await page.getByLabel('Line description').last().fill('Uniform not returned')
    await page.getByLabel(/^Amount for/).last().fill('500')
    await page.getByRole('button', { name: 'Save draft' }).click()
    await expect(page.getByLabel('Line description').last()).toHaveValue('Uniform not returned')
    await expect(page.getByLabel(/^Amount for/).last()).toHaveValue('500')
    await shot(page, FLOW, 'fnf-draft-saved')
    await page.getByRole('button', { name: 'Submit for approval' }).click()
    await expect(page.getByRole('status').filter({ hasText: /sent for approval/i })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Submit for approval' })).toBeHidden()
    await shot(page, FLOW, 'fnf-submitted')
  })

  test('9.3 owner approves the settlement from the Approvals inbox', async ({ as }) => {
    const { page } = await as('admin')
    const { people } = loadRun()
    await go(page, '/approvals?tab=exit')
    const card = page.getByText(people.emp2.name).first().locator('xpath=ancestor::div[.//button[normalize-space()="Approve"]][1]')
    await shot(page, FLOW, 'owner-inbox')
    await card.getByRole('button', { name: 'Approve' }).click()
    await confirmStepUp(page, loadRun().password)
    await expect(page.getByText(people.emp2.name)).toBeHidden()
  })

  test('9.4 settlement is marked paid (confirm dialog): employee becomes Exited', async ({ as }) => {
    const run = loadRun()
    const { page } = await as('hr')
    await go(page, `/employees/${run.people.emp2.employeeId}`)
    await page.getByRole('main').getByRole('button', { name: /Exit/ }).first().click()
    await page.getByRole('button', { name: 'Mark paid' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('Mark the settlement paid?')
    await shot(page, FLOW, 'mark-paid-confirm')
    await confirmDialog(page, 'Mark paid')
    await confirmStepUp(page, run.password)
    await expect(page.getByText(/login disabled/i).first()).toBeVisible()
    await shot(page, FLOW, 'exited')
    // Statement and letters can be downloaded
    const dl = page.waitForEvent('download', { timeout: 30_000 })
    await page.getByRole('button', { name: 'F&F statement' }).click()
    expect((await dl).suggestedFilename()).toMatch(/FnF-.*\.pdf/)
  })

  test('9.5 the exited employee can no longer sign in', async ({ browser }) => {
    const { people, password } = loadRun()
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    await page.goto('/login')
    await page.getByPlaceholder('you@company.com').fill(people.emp2.email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: /^Sign in/ }).click()
    await expect(page).toHaveURL(/\/login/)
    await expect(page.getByText(/disabled|deactivated|invalid|incorrect|no longer/i).first()).toBeVisible()
    await shot(page, FLOW, 'login-refused')
    await ctx.close()
  })

  test('9.6 exited employee leaves the Active list but shows under Exited', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await go(page, '/employees')
    await page.getByPlaceholder('Search by name, employee code or email').fill(people.emp2.name.split(' ').pop()) // the last name; the full name finds nothing (QA-08)
    await expect(page.getByText(people.emp2.name)).toBeHidden()
    await page.getByRole('button', { name: 'Exited' }).click()
    await expect(page.getByText(people.emp2.name).first()).toBeVisible()
    await shot(page, FLOW, 'employees-exited-filter')
  })

  test('9.7 login is also switched off on the Users page', async ({ as }) => {
    const { page } = await as('admin')
    const { people } = loadRun()
    await go(page, '/settings/users')
    await page.getByPlaceholder(/Search/i).first().fill(people.emp2.email).catch(() => {})
    const row = page.getByRole('row', { name: new RegExp(people.emp2.email.replace(/[+.]/g, '\\$&')) })
    await expect(row).toBeVisible()
    await expect(row.getByRole('switch')).not.toBeChecked() // login is switched off
    await shot(page, FLOW, 'users-page')
  })
})
