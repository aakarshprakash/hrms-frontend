import fs from 'node:fs'
import { test, expect } from './helpers/fixtures.js'
import { loadRun } from './helpers/run.js'
import { shot } from './helpers/shot.js'
import { go, pick, confirmDialog, confirmStepUp } from './helpers/ui.js'
import { prevMonth } from './helpers/dates.js'

const FLOW = '07-payroll'
const INCENTIVE = 1500
const pm = prevMonth()

/** Open the Head Office run of a month (default: the previous month) from the runs list. */
async function openRun(page, month = pm) {
  await go(page, '/payroll/runs')
  const heading = page.getByText(new RegExp('^' + month.name + ' ' + month.year + '$')).first()
  const group = heading.locator('xpath=ancestor::div[.//button[contains(., "Head Office")]][1]')
  await group.getByRole('button', { name: /Head Office/ }).first().click()
  await expect(page).toHaveURL(/\/payroll\/runs\/\d+/)
  await expect(page.getByRole('heading', { name: new RegExp(month.name + ' ' + month.year) }).first()).toBeVisible()
}


test.describe('Flow 7: payroll', () => {
  test('7.0 owner sets the branch policy for unrecorded days to Paid and a salary debit account', async ({ as }) => {
    // Punches cannot be back-dated, so last month has no attendance. LOP then comes only from the Absent mark in flow 4.
    const { page } = await as('admin')
    await go(page, '/settings/branches')
    await page.getByRole('button', { name: 'Edit' }).first().click()
    const dlg = page.getByRole('dialog', { name: /^Edit Head Office/ })
    await pick(dlg, 'Day with no punch and no leave', 'Paid', { exact: true })
    await dlg.getByLabel('Salary debit account').fill('68560500000008')
    await dlg.getByRole('button', { name: 'Save changes' }).click()
    await expect(dlg).toBeHidden()
    await shot(page, FLOW, 'branch-policy-paid')
  })

  test('7.1 HR opens a new payroll: it defaults to the previous month', async ({ as }) => {
    const { page } = await as('hr')
    await go(page, '/payroll/runs')
    // Re-run safe: drop an unfinished run of that month left by an earlier attempt.
    if (await page.getByText(new RegExp('^' + pm.name + ' ' + pm.year + '$')).count()) {
      await openRun(page)
      if (await page.getByRole('button', { name: 'Delete run' }).count()) {
        await page.getByRole('button', { name: 'Delete run' }).click()
        await confirmDialog(page, 'Delete run')
        await expect(page).toHaveURL(/\/payroll\/runs$/)
      }
    }
    await page.getByRole('button', { name: 'New payroll' }).first().click()
    const dlg = page.getByRole('dialog', { name: 'New payroll' })
    await expect(dlg.getByRole('combobox', { name: 'Month' })).toHaveText(pm.name)
    await expect(dlg.getByRole('combobox', { name: 'Year' })).toHaveText(String(pm.year))
    await shot(page, FLOW, 'new-payroll-defaults')
    await dlg.getByRole('button', { name: 'Create' }).click()
    await expect(dlg).toBeHidden()
    await expect(page.getByText(new RegExp('^' + pm.name + ' ' + pm.year + '$')).first()).toBeVisible()
    await shot(page, FLOW, 'runs-list')
  })

  test('7.2 HR adds an incentive adjustment; removing an adjustment asks for confirmation', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await openRun(page)
    await page.getByRole('button', { name: 'Adjustments' }).click()

    const add = async (typeLabel, component, amount, who, note) => {
      await page.getByRole('button', { name: 'Add', exact: true }).click()
      const dlg = page.getByRole('dialog', { name: 'Add adjustment' })
      await dlg.getByRole('button', { name: typeLabel }).click()
      await pick(dlg, 'Component', component)
      await dlg.getByLabel('Amount').fill(String(amount))
      await dlg.getByLabel('Note').fill(note)
      await dlg.getByPlaceholder('Search employees…').fill(who.name)
      await dlg.getByRole('checkbox').first().check()
      await dlg.getByRole('button', { name: 'Add adjustment' }).click()
      await expect(dlg).toBeHidden()
    }
    await add('Incentive / allowance', 'Sales Incentive', INCENTIVE, people.emp1, 'QA 9 vehicles delivered')
    await expect(page.getByText('QA 9 vehicles delivered')).toBeVisible()
    await shot(page, FLOW, 'adjustment-added')

    await add('Deduction / recovery', 'QA Canteen Deduction', 200, people.emp2, 'QA to be removed')
    const row = page.getByRole('row', { name: /QA to be removed/ })
    await row.getByRole('button', { name: 'Remove' }).click()
    await expect(page.getByRole('alertdialog')).toContainText('Remove this adjustment?')
    await shot(page, FLOW, 'adjustment-remove-confirm')
    await confirmDialog(page, 'Cancel') // cancelling keeps it
    await expect(row).toBeVisible()
    await row.getByRole('button', { name: 'Remove' }).click()
    await confirmDialog(page, 'Remove')
    await expect(page.getByText('QA to be removed')).toBeHidden()
    await expect(page.getByText('QA 9 vehicles delivered')).toBeVisible()
  })

  test('7.3 HR processes the run and reviews payslips (incentive, one day loss of pay)', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await openRun(page)
    await expect(page.getByText(/Step 1/)).toBeVisible()
    await page.getByRole('button', { name: 'Process payroll' }).click()
    await expect(page.getByText(/Step 2/)).toBeVisible({ timeout: 60_000 })
    await shot(page, FLOW, 'processed-review')
    const row1 = page.getByRole('row', { name: new RegExp(people.emp1.name) })
    await expect(row1).toBeVisible()
    // emp2 carries the 1 day loss of pay marked in flow 4; emp1 none.
    const row2 = page.getByRole('row', { name: new RegExp(people.emp2.name) })
    await expect(row2.getByRole('cell').nth(2)).toHaveText(/^1(\.0+)?$/)
    await expect(row1.getByRole('cell').nth(2)).toHaveText(/^0(\.0+)?$/)
    await row1.click()
    const detail = page.getByRole('dialog', { name: new RegExp(people.emp1.name) })
    await expect(detail).toContainText(/Sales Incentive/)
    await expect(detail).toContainText(/1,500/)
    await expect(detail).toContainText(/Provident Fund|PF/i)
    await shot(page, FLOW, 'payslip-breakdown-emp1')
  })

  test('7.3b the approved salary advance is recovered in the month HR chose (previous month, QA-05 fixed)', async ({ as }) => {
    // Flow 6 has HR pick the previous month as the first deduction; that run was processed in 7.3.
    const { page } = await as('hr')
    const { people } = loadRun()
    await openRun(page, pm)
    await page.getByRole('row', { name: new RegExp(people.emp1.name) }).click()
    const detail = page.getByRole('dialog', { name: new RegExp(people.emp1.name) })
    await expect(detail).toContainText(/Salary advance recovery/i)
    await expect(detail).toContainText(/1,000/)
    await shot(page, FLOW, 'advance-recovery-chosen-month')
  })

  test('7.4 owner finalizes and publishes (step-up confirmation) then marks paid', async ({ as }) => {
    const run = loadRun()
    const { page } = await as('admin')
    await openRun(page)
    await page.getByRole('button', { name: /Finalize/ }).click()
    await expect(page.getByRole('alertdialog')).toContainText('Finalize and publish payslips?')
    await shot(page, FLOW, 'finalize-confirm')
    await confirmDialog(page, 'Finalize')
    await confirmStepUp(page, run.password)
    await expect(page.getByText(/Step 3/)).toBeVisible({ timeout: 30_000 })
    await page.getByRole('button', { name: 'Mark as paid' }).click()
    const dlg = page.getByRole('dialog', { name: 'Mark salaries as paid' })
    await dlg.getByLabel('Payment reference').fill('QA-NEFT-0001')
    await dlg.getByRole('button', { name: 'Mark paid' }).click()
    await confirmStepUp(page, run.password)
    await expect(page.getByText(/^Paid/).first()).toBeVisible({ timeout: 30_000 })
    await shot(page, FLOW, 'paid')
  })

  test('7.5a bank export warns about employees without bank details', async ({ as }) => {
    const { page } = await as('admin')
    const { people } = loadRun()
    await openRun(page)
    await page.getByRole('button', { name: 'Bank transfer file' }).click()
    const dlg = page.getByRole('dialog', { name: 'Bank transfer' })
    // The list of missing details appears when an export is attempted.
    await dlg.getByRole('button', { name: 'Bank sheet (Excel)' }).click()
    await confirmStepUp(page, loadRun().password)
    await expect(dlg).toContainText('Add bank account and IFSC for these employees')
    await expect(dlg).toContainText(people.manager.name)
    await expect(dlg).toContainText(people.emp2.name)
    await shot(page, FLOW, 'bank-modal-missing-details')
  })

  test('7.5b HR adds bank details for the two employees listed', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    for (const [i, who] of [people.manager, people.emp2].entries()) {
      await go(page, `/employees/${who.employeeId}/edit`)
      await page.getByLabel('Bank Name').fill('QA Test Bank')
      await page.getByLabel('Bank Branch').fill('Kochi Main')
      await page.getByLabel('Account Number').fill(`90002222333${i}`)
      await page.getByLabel('IFSC / Routing Code').fill('QATB0000001')
      await page.getByRole('button', { name: /Save|Update/ }).first().click()
      await expect(page).toHaveURL(new RegExp(`/employees/${who.employeeId}$`))
    }
  })

  test('7.5c bank transfer file downloads (Excel sheet and request letter)', async ({ as }) => {
    const run = loadRun()
    const { page } = await as('admin')
    await openRun(page)
    await page.getByRole('button', { name: 'Bank transfer file' }).click()
    const dlg = page.getByRole('dialog', { name: 'Bank transfer' })
    await expect(dlg).not.toContainText('Add bank account and IFSC')
    await shot(page, FLOW, 'bank-modal')
    for (const [button, ext] of [['Bank sheet (Excel)', /\.xlsx?$/i], ['Request letter (PDF)', /\.pdf$/i]]) {
      const dl = page.waitForEvent('download', { timeout: 30_000 })
      await dlg.getByRole('button', { name: button }).click()
      await confirmStepUp(page, run.password)
      const file = await dl
      expect(file.suggestedFilename()).toMatch(ext)
      expect(fs.statSync(await file.path()).size).toBeGreaterThan(500)
    }
  })

  test('7.6 employee sees the payslip and downloads the PDF', async ({ as }) => {
    const { page } = await as('emp1')
    await go(page, '/payroll/payslips')
    await expect(page.getByRole('heading', { name: 'My payslips' })).toBeVisible()
    await expect(page.getByText(new RegExp(pm.name + ' ' + pm.year)).first()).toBeVisible()
    await shot(page, FLOW, 'employee-payslips')
    const dl = page.waitForEvent('download', { timeout: 30_000 })
    await page.getByRole('button', { name: 'PDF' }).first().click()
    const file = await dl
    expect(file.suggestedFilename()).toMatch(/payslip-\d+\.pdf/)
    expect(fs.readFileSync(await file.path()).subarray(0, 4).toString()).toBe('%PDF')
  })
})
