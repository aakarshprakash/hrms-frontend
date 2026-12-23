import { test, expect } from './helpers/fixtures.js'
import { loadRun, saveRun } from './helpers/run.js'
import { shot } from './helpers/shot.js'
import { go, pick } from './helpers/ui.js'
import { nextWorkingDay } from './helpers/dates.js'

const FLOW = '05-leave'

async function applyCasual(page, date, reason) {
  await go(page, '/leaves')
  await page.getByRole('button', { name: 'Apply leave' }).first().click()
  const dlg = page.getByRole('dialog', { name: 'Apply for leave' })
  await dlg.getByRole('button', { name: /Casual Leave/ }).click()
  await dlg.locator('input[type=date]').first().fill(date)
  await dlg.locator('input[type=date]').last().fill(date)
  await dlg.getByPlaceholder(/A line for your approver/).fill(reason)
  await dlg.getByRole('button', { name: /Submit request/ }).click()
  await expect(dlg).toBeHidden()
}

/** Casual leave balance shown on the employee's /leaves page. */
async function casualAvailable(page) {
  await go(page, '/leaves')
  const tile = page.getByRole('main').getByRole('button', { name: /^Casual Leave/ })
  return Number((await tile.innerText()).match(/(\d+(?:\.\d+)?)\s*\//)[1])
}

const approvalCard = (page, text) =>
  page.getByText(text).first().locator('xpath=ancestor::div[.//button[normalize-space()="Approve"]][1]')

test.describe('Flow 5: leave', () => {
  test('5.1 employee applies, manager approves, balance and team calendar update', async ({ as }) => {
    const approveDate = nextWorkingDay(3)
    saveRun({ leaveApproveDate: approveDate })
    const emp = await as('emp1')
    const before = await casualAvailable(emp.page)
    await applyCasual(emp.page, approveDate, 'QA approve me: family function')
    await expect(emp.page.getByText('Pending').first()).toBeVisible()
    await shot(emp.page, FLOW, 'applied')

    const mgr = await as('manager')
    await go(mgr.page, '/approvals?tab=leave')
    const card = approvalCard(mgr.page, 'QA approve me')
    await expect(card).toContainText(loadRun().people.emp1.name)
    await shot(mgr.page, FLOW, 'manager-inbox')
    await card.getByRole('button', { name: 'Approve' }).click()
    await expect(mgr.page.getByText('QA approve me')).toBeHidden()

    await go(emp.page, '/leaves')
    await expect(emp.page.getByText('Approved').first()).toBeVisible()
    expect(await casualAvailable(emp.page)).toBe(before - 1)
    await shot(emp.page, FLOW, 'balance-after-approval')

    // Team calendar (manager) shows the approved day for that employee.
    await go(mgr.page, '/leaves')
    await mgr.page.getByRole('button', { name: 'Team calendar' }).click()
    const [, month] = approveDate.split('-')
    if (Number(month) !== new Date().getMonth() + 1) await mgr.page.getByRole('button', { name: 'Next month' }).click()
    await expect(mgr.page.getByTitle(new RegExp(loadRun().people.emp1.first)).first()).toBeVisible()
    await shot(mgr.page, FLOW, 'team-calendar')
  })

  test('5.2 second application is rejected; rejecting needs a reason; balance is unchanged', async ({ as }) => {
    const rejectDate = nextWorkingDay(9)
    const emp = await as('emp1')
    const before = await casualAvailable(emp.page)
    await applyCasual(emp.page, rejectDate, 'QA reject me: not needed')

    const mgr = await as('manager')
    await go(mgr.page, '/approvals?tab=leave')
    const card = approvalCard(mgr.page, 'QA reject me')
    await card.getByRole('button', { name: 'Reject' }).click()
    // No reason yet: the request must stay and the app must ask for one.
    await expect(mgr.page.getByText(/Add a reason to reject/)).toBeVisible()
    await expect(mgr.page.getByText('QA reject me')).toBeVisible()
    await shot(mgr.page, FLOW, 'reject-needs-reason')
    await mgr.page.getByLabel('Reason for rejecting').fill('QA: team is short that week')
    await approvalCard(mgr.page, 'QA reject me').getByRole('button', { name: 'Reject' }).click()
    await expect(mgr.page.getByText('QA reject me')).toBeHidden()

    await go(emp.page, '/leaves')
    await expect(emp.page.getByText('Rejected').first()).toBeVisible()
    expect(await casualAvailable(emp.page)).toBe(before)
    await shot(emp.page, FLOW, 'rejected-balance-unchanged')
  })

  test('5.3 HR sees both requests in All requests and the balances page', async ({ as }) => {
    const { page } = await as('hr')
    await go(page, '/leaves')
    await page.getByRole('button', { name: 'All requests' }).click()
    await pick(page, page.getByRole('main').getByRole('combobox').first(), 'All statuses')
    const row = page.getByRole('row', { name: new RegExp(loadRun().people.emp1.name) })
    await expect(row).toHaveCount(2) // one approved, one rejected
    await expect(row.filter({ hasText: 'Approved' })).toHaveCount(1)
    await expect(row.filter({ hasText: 'Rejected' })).toHaveCount(1)
    await shot(page, FLOW, 'all-requests')
    await go(page, '/leaves/balances')
    await expect(page.getByRole('heading', { name: /balances/i }).first()).toBeVisible()
    await shot(page, FLOW, 'balances')
  })
})
