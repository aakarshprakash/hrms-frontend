import { test, expect } from './helpers/fixtures.js'
import { loadRun, saveRun } from './helpers/run.js'
import { shot } from './helpers/shot.js'
import { go } from './helpers/ui.js'
import { daysAgo, prevMonthDay } from './helpers/dates.js'

const FLOW = '04-attendance'

test.describe('Flow 4: attendance', () => {
  test('4.1 employee punches in and out on the web', async ({ as }) => {
    const { page } = await as('emp1')
    await go(page, '/attendance')
    await expect(page.getByRole('heading', { name: 'My attendance' })).toBeVisible()
    await page.getByRole('button', { name: 'Check in' }).click()
    await expect(page.getByRole('button', { name: 'Check out' })).toBeVisible()
    await expect(page.getByText('Check in').first()).toBeVisible()
    await shot(page, FLOW, 'punched-in')
    await page.getByRole('button', { name: 'Check out' }).click()
    await expect(page.getByRole('button', { name: 'Check out' })).toBeHidden()
    await expect(page.getByText('Present').first()).toBeVisible()
    await shot(page, FLOW, 'punched-out')
  })

  test('4.2 regularization: employee requests a correction, manager approves it', async ({ as }) => {
    const date = daysAgo(1)
    const emp = await as('emp1')
    await go(emp.page, '/attendance/regularizations')
    await emp.page.getByRole('button', { name: 'New request' }).first().click()
    const dlg = emp.page.getByRole('dialog', { name: 'Request an attendance correction' })
    await dlg.locator('input[type=date]').fill(date)
    await dlg.getByLabel('Actual check-in').fill('09:05')
    await dlg.getByLabel('Actual check-out').fill('18:10')
    await dlg.getByLabel('Reason').fill('QA: forgot to punch, was at the showroom')
    await dlg.getByRole('button', { name: 'Submit request' }).click()
    await expect(dlg).toBeHidden()
    await expect(emp.page.getByText('Pending').first()).toBeVisible()
    await shot(emp.page, FLOW, 'regularization-requested')

    const mgr = await as('manager')
    await go(mgr.page, '/approvals?tab=regularization')
    const card = mgr.page.getByText(loadRun().people.emp1.name).first().locator('xpath=ancestor::div[.//button[normalize-space()="Approve"]][1]')
    await expect(card).toContainText('forgot to punch')
    await shot(mgr.page, FLOW, 'manager-inbox-regularization')
    await card.getByRole('button', { name: 'Approve' }).click()
    await expect(mgr.page.getByText(/caught up/i)).toBeVisible()

    await go(emp.page, '/attendance/regularizations')
    await expect(emp.page.getByText('Approved').first()).toBeVisible()
    await go(emp.page, '/attendance')
    await expect(emp.page.getByRole('row', { name: /09:05/ }).first()).toBeVisible()
    await shot(emp.page, FLOW, 'regularization-applied')
  })

  test('4.3 HR marks Absent in Team attendance (loss-of-pay confirmation) and Present with times', async ({ as }) => {
    const { people } = loadRun()
    const lopDate = prevMonthDay(11)
    saveRun({ lopDate })
    const { page } = await as('hr')
    await go(page, '/attendance/manage')
    await expect(page.getByRole('heading', { name: 'Team attendance' })).toBeVisible()
    await page.getByLabel('Date', { exact: true }).fill(lopDate)
    await page.getByPlaceholder('Search by name or code').fill(people.emp2.name)
    const row = page.getByRole('row', { name: new RegExp(people.emp2.name) })
    await expect(row).toBeVisible()
    await row.getByRole('button', { name: 'Mark' }).click()
    await page.getByRole('menuitem', { name: /Absent/ }).click()
    const confirm = page.getByRole('alertdialog')
    await expect(confirm).toContainText(/loss of pay/i)
    await shot(page, FLOW, 'absent-lop-confirmation')
    await confirm.getByRole('button', { name: 'Mark absent' }).click()
    await expect(row.getByText('Absent')).toBeVisible()
    await shot(page, FLOW, 'marked-absent')

    // A non-LOP status applies at once (no confirmation).
    await page.getByPlaceholder('Search by name or code').fill(people.emp1.name)
    const row1 = page.getByRole('row', { name: new RegExp(people.emp1.name) })
    await row1.getByRole('button', { name: 'Mark' }).click()
    await page.getByRole('menuitem', { name: /Present/ }).click()
    await expect(page.getByRole('alertdialog')).toBeHidden()
    await expect(row1.getByText('Present')).toBeVisible()
  })

  test('4.4 attendance reports and Analytics > Attendance Analysis load', async ({ as }) => {
    const { page } = await as('hr')
    await go(page, '/attendance/reports')
    await expect(page.getByRole('heading', { name: 'Attendance reports' })).toBeVisible()
    await page.getByRole('button', { name: /Daily attendance/ }).click()
    await page.getByRole('button', { name: 'This month' }).click()
    await expect(page.getByRole('table').first()).toBeVisible()
    await shot(page, FLOW, 'report-daily')
    await page.getByRole('button', { name: /Absentees/ }).click()
    await shot(page, FLOW, 'report-absentees')

    await go(page, '/analytics/attendance')
    await expect(page.getByRole('heading', { name: 'Attendance analysis' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Daily trend' })).toBeVisible()
    await expect(page.getByText(/something went wrong|couldn.t load/i)).toHaveCount(0)
    await shot(page, FLOW, 'analytics-attendance')
  })
})
