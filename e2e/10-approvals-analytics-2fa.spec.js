import { test, expect } from './helpers/fixtures.js'
import { loadRun } from './helpers/run.js'
import { login } from './helpers/auth.js'
import { shot } from './helpers/shot.js'
import { go } from './helpers/ui.js'
import { nextWorkingDay } from './helpers/dates.js'

const FLOW = '10-approvals-analytics-2fa'

test.describe('Flow 10: approvals inbox, employee analysis, optional 2FA', () => {
  test('10.1 a new request reaches the manager inbox with a count, and clears when decided', async ({ as }) => {
    const emp = await as('emp1')
    await go(emp.page, '/leaves')
    await emp.page.getByRole('button', { name: 'Apply leave' }).first().click()
    const dlg = emp.page.getByRole('dialog', { name: 'Apply for leave' })
    await dlg.getByRole('button', { name: /Casual Leave/ }).click()
    const date = nextWorkingDay(6)
    await dlg.locator('input[type=date]').first().fill(date)
    await dlg.locator('input[type=date]').last().fill(date)
    await dlg.getByPlaceholder(/A line for your approver/).fill('QA flow 10 inbox check')
    await dlg.getByRole('button', { name: /Submit request/ }).click()
    await expect(dlg).toBeHidden()

    const mgr = await as('manager')
    await go(mgr.page, '/approvals')
    await expect(mgr.page.getByRole('button', { name: /^Leave 1$/ })).toBeVisible()
    await expect(mgr.page.getByText('QA flow 10 inbox check')).toBeVisible()
    await shot(mgr.page, FLOW, 'inbox-with-count')
    const card = mgr.page.getByText('QA flow 10 inbox check').locator('xpath=ancestor::div[.//button[normalize-space()="Approve"]][1]')
    await card.getByRole('button', { name: 'Approve' }).click()
    await expect(mgr.page.getByText(/caught up/i)).toBeVisible()
    await shot(mgr.page, FLOW, 'inbox-cleared')
  })

  test('10.2 owner inbox shows every module tab; Analytics > Employee analysis loads', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/approvals')
    for (const tab of ['Leave', 'Regularization', 'Overtime', 'Salary advance', 'Incentive', 'Exit & F&F']) {
      await expect(page.getByRole('main').getByRole('button', { name: new RegExp(`^${tab}`) })).toBeVisible()
    }
    await shot(page, FLOW, 'owner-inbox')
    await go(page, '/analytics/employees')
    await expect(page.getByRole('heading', { name: 'Employee analysis' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Headcount' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Workforce composition' })).toBeVisible()
    await expect(page.getByText(/something went wrong|couldn.t load/i)).toHaveCount(0)
    await shot(page, FLOW, 'employee-analysis')
    await page.getByRole('button', { name: 'Gender' }).click()
    await expect(page.getByRole('heading', { name: 'Workforce composition' })).toBeVisible()
  })

  test('10.3 two-factor is optional: sign-in goes straight to the app; security page offers it as opt-in', async ({ browser }) => {
    const run = loadRun()
    for (const who of ['admin', 'hr']) {
      const ctx = await browser.newContext()
      const page = await ctx.newPage()
      await login(page, run.people[who].email, run.password)
      await expect(page).toHaveURL(/\/dashboard|\/$/)
      await expect(page).not.toHaveURL(/two-factor/)
      await go(page, '/account/security')
      await expect(page.getByText('Two-factor authentication')).toBeVisible()
      await expect(page.getByText('Off', { exact: true })).toBeVisible()
      await expect(page.getByText(/Required by your organisation/)).toHaveCount(0)
      await shot(page, FLOW, `${who}-security-page`)
      if (who === 'admin') {
        await page.getByRole('link', { name: 'Set up' }).click()
        await expect(page).toHaveURL(/\/security\/two-factor/)
        await shot(page, FLOW, 'two-factor-setup-opt-in')
        await go(page, '/dashboard') // not trapped on the enrolment page
        await expect(page).toHaveURL(/\/dashboard/)
      }
      await ctx.close()
    }
  })
})
