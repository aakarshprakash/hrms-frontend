import { test, expect } from './helpers/fixtures.js'
import { loadRun } from './helpers/run.js'
import { shot } from './helpers/shot.js'
import { go, pick, submitAndWait, confirmDialog } from './helpers/ui.js'
import { JOINING_DATE } from './helpers/people.js'

const FLOW = '03-salary'
const rupees = (n) => new RegExp(`₹\\s?${n.toLocaleString('en-IN')}(?:\\.00)?`)

test.describe('Flow 3: salary structure', () => {
  test('3.1 owner adds a fixed deduction component (canteen)', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/payroll/settings')
    if (await page.getByText('QA Canteen Deduction').count()) return // re-run on the same company
    await page.getByRole('button', { name: 'Add component' }).click()
    const dlg = page.getByRole('dialog', { name: 'New pay component' })
    await dlg.getByRole('textbox', { name: /^Name/ }).fill('QA Canteen Deduction')
    await dlg.getByLabel('Code').fill('QCAN')
    await pick(dlg, 'Type', 'Deduction')
    await submitAndWait(page, dlg.getByRole('button', { name: 'Save' }), '/salary-components')
    await expect(page.getByText('QA Canteen Deduction')).toBeVisible()
    await shot(page, FLOW, 'deduction-component')
  })

  test('3.2 HR builds employee 1 structure: fixed basic + HRA 40% of basic + conveyance - canteen', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await go(page, `/employees/${people.emp1.employeeId}/salary`)
    await expect(page.getByRole('heading', { name: 'Salary structure' })).toBeVisible()
    // Re-run safe: clear any lines from an earlier run first (each removal asks for confirmation).
    const remove = page.getByRole('button', { name: 'Remove' })
    for (let n = await remove.count(); n > 0; n--) {
      await remove.first().click()
      await confirmDialog(page, 'Remove')
      await expect(page.getByRole('alertdialog')).toBeHidden()
      await expect(remove).toHaveCount(n - 1)
    }
    const lines = [
      ['Basic', '20000'],
      ['House Rent Allowance', '40'], // percentage component: 40% of basic
      ['Conveyance Allowance', '1600'],
      ['QA Canteen Deduction', '500'],
    ]
    for (const [component, amount] of lines) {
      await page.getByRole('button', { name: 'Add line' }).click()
      const dlg = page.getByRole('dialog', { name: 'Add salary line' })
      await pick(dlg, 'Component', component, { exact: false })
      await dlg.getByRole('spinbutton').first().fill(amount)
      await dlg.locator('input[type=date]').first().fill(JOINING_DATE)
      await dlg.getByRole('button', { name: 'Add', exact: true }).click()
      await expect(dlg).toBeHidden()
      await expect(page.getByText(component).first()).toBeVisible()
    }
    await expect(page.getByText('40% of basic')).toBeVisible()
    // Summary cards: gross 20,000 + 8,000 + 1,600 = 29,600; fixed deductions 500
    await expect(page.getByText(rupees(29600)).first()).toBeVisible()
    await expect(page.getByText(rupees(500)).first()).toBeVisible()
    await shot(page, FLOW, 'structure-employee1')
  })

  test('3.3 profile Payroll tab: HRA shows in rupees and Net monthly = gross - fixed deductions', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await go(page, `/employees/${people.emp1.employeeId}`)
    await page.getByRole('main').getByRole('button', { name: 'Payroll' }).click()
    const hra = page.getByText('House Rent Allowance', { exact: true }).locator('../..')
    await expect(hra).toContainText(rupees(8000))
    await expect(hra).toContainText('40% of basic')
    const net = page.getByText('Net monthly', { exact: true }).locator('../..')
    await expect(net).toContainText(rupees(29100)) // 29,600 - 500
    await expect(net).toContainText(/Gross\s+₹\s?29,600/)
    await shot(page, FLOW, 'profile-payroll-tab')
  })

  test('3.4 other employees: "Set from monthly gross" builds Basic 50%, HRA 40% of basic, conveyance, special', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    for (const [key, gross] of [['manager', 40000], ['emp2', 25000]]) {
      await go(page, `/employees/${people[key].employeeId}/salary`)
      await page.getByRole('button', { name: 'Set from monthly gross' }).click()
      const dlg = page.getByRole('dialog', { name: 'Set salary from monthly gross' })
      await dlg.getByLabel('Monthly gross').fill(String(gross))
      await dlg.locator('input[type=date]').first().fill(JOINING_DATE)
      await dlg.getByRole('button', { name: 'Apply' }).click()
      await expect(dlg).toBeHidden()
      await expect(page.getByText(rupees(gross)).first()).toBeVisible()
      await shot(page, FLOW, `structure-${key}`)
    }
  })
})
