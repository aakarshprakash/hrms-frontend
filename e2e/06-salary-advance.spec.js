import { test, expect } from './helpers/fixtures.js'
import { loadRun, saveRun } from './helpers/run.js'
import { shot } from './helpers/shot.js'
import { go, pick } from './helpers/ui.js'
import { prevMonth } from './helpers/dates.js'

const FLOW = '06-salary-advance'
const ADVANCE = 3000
const MONTHS_TO_REPAY = 3

test.describe('Flow 6: salary advance', () => {
  test('6.1 employee requests an advance', async ({ as }) => {
    const { page } = await as('emp1')
    await go(page, '/payroll/loans')
    const ask = page.getByRole('button', { name: 'Request an advance' })
    if (await ask.isDisabled()) { // one pending request at a time: withdraw a leftover from an earlier run
      await page.getByRole('button', { name: 'Cancel', exact: true }).first().click()
      await expect(ask).toBeEnabled()
    }
    await ask.click()
    const dlg = page.getByRole('dialog', { name: 'Request a salary advance' })
    await dlg.getByLabel('Amount').fill(String(ADVANCE))
    await pick(dlg, 'Repay over', `${MONTHS_TO_REPAY} months`)
    await dlg.getByLabel('Reason').fill('QA advance: bike service')
    await expect(dlg.getByText(/will be deducted from each salary/)).toBeVisible()
    await shot(page, FLOW, 'request-form')
    await dlg.getByRole('button', { name: 'Send request' }).click()
    await expect(dlg).toBeHidden()
    await expect(page.getByText('Waiting').first()).toBeVisible()
    await shot(page, FLOW, 'requested')
  })

  test('6.2 approval chain: HR approves step 1 (choosing the first deduction month), the owner gives final approval', async ({ as }) => {
    const pm = prevMonth()
    const name = loadRun().people.emp1.name
    const hr = await as('hr')
    await go(hr.page, '/payroll/loans')
    await expect(hr.page.getByText(/Advance requests · 1 waiting/)).toBeVisible()
    await shot(hr.page, FLOW, 'hr-loans-waiting')
    await hr.page.getByRole('button', { name: 'Approve' }).first().click()
    const dlg = hr.page.getByRole('dialog', { name: /^Approve advance/ })
    // First deduction in the payroll that is run next: the previous month (the run defaults to it).
    await dlg.getByRole('combobox').first().click()
    await hr.page.getByRole('option', { name: pm.name }).click()
    await dlg.locator('input[type=number]').last().fill(String(pm.year))
    await shot(hr.page, FLOW, 'hr-approve-form')
    await dlg.getByRole('button', { name: 'Approve' }).click()
    await expect(dlg).toBeHidden()

    const owner = await as('admin')
    await go(owner.page, '/approvals?tab=salary_advance')
    const toggle = owner.page.getByRole('button', { name: 'Everything I can act on' })
    if (await toggle.count()) await toggle.click()
    const card = owner.page.getByText(name).first().locator('xpath=ancestor::div[.//button[normalize-space()="Approve"]][1]')
    await expect(card).toContainText(/Step 2 of 2/)
    await shot(owner.page, FLOW, 'owner-inbox')
    await card.getByRole('button', { name: 'Approve' }).click()
    await expect(owner.page.getByText(name)).toBeHidden()
  })

  test('6.3 request shows Approved to the employee and a recovery on Loans & advances', async ({ as }) => {
    const { page } = await as('emp1')
    await go(page, '/payroll/loans')
    await expect(page.getByText('Approved').first()).toBeVisible()
    await expect(page.getByText(/Salary advance/i).first()).toBeVisible()
    await shot(page, FLOW, 'employee-view-approved')
    const hr = await as('hr')
    await go(hr.page, '/payroll/loans')
    await expect(hr.page.getByText(loadRun().people.emp1.name).first()).toBeVisible()
    await expect(hr.page.getByText(/₹\s?3,000/).first()).toBeVisible()
    await shot(hr.page, FLOW, 'hr-loans-list')
    saveRun({ advance: { amount: ADVANCE, months: MONTHS_TO_REPAY, emi: ADVANCE / MONTHS_TO_REPAY } })
  })
  // QA-05 (fixed): the month HR picks survives the owner's final approval.
  test('6.4 first-deduction month chosen at HR approval is honoured', async ({ as }) => {
    const { page } = await as('hr')
    await go(page, '/payroll/loans')
    const pm = prevMonth()
    await expect(page.getByRole('row', { name: new RegExp(loadRun().people.emp1.name) })).toContainText(`${pm.name.slice(0, 3)} ${pm.year}`)
  })
})
