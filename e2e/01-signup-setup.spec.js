import { test, expect } from './helpers/fixtures.js'
import { newRun, loadRun, saveRun } from './helpers/run.js'
import { TEMP_PASSWORD, login, rememberLogin } from './helpers/auth.js'
import { shot } from './helpers/shot.js'
import { pick, submitAndWait, go } from './helpers/ui.js'
import { daysAhead } from './helpers/dates.js'

const FLOW = '01-signup-setup'


test.describe('Flow 1: company signup and setup', () => {
  test('1.1 sign up a new company (email OTP, plan, review)', async ({ page }) => {
    const run = newRun()
    const a = run.people.admin
    await page.goto('/signup')
    await expect(page.getByRole('heading', { name: 'Create your admin account' })).toBeVisible()
    await page.getByLabel('First name').fill(a.first)
    await page.getByLabel('Last name').fill(a.last)
    await page.getByPlaceholder('you@company.com').fill(a.email) // BUG QA-01: label not linked to input
    await page.getByRole('button', { name: 'Verify email' }).click()
    // Local dev mailer: the 6-digit code is shown on screen.
    const devCode = page.getByText(/Development mode/)
    await expect(devCode).toBeVisible()
    const code = (await devCode.textContent()).match(/\d{6}/)[0]
    await page.getByPlaceholder('••••••').fill(code)
    await page.getByRole('button', { name: 'Confirm code' }).click()
    await expect(page.getByText('Email verified')).toBeVisible()
    await page.locator('input[autocomplete="new-password"]').fill(run.password) // BUG QA-01: no accessible name
    await shot(page, FLOW, 'signup-account')
    await page.getByRole('button', { name: /Continue/ }).click()

    await expect(page.getByRole('heading', { name: 'Workspace details' })).toBeVisible()
    await page.getByLabel('Organisation name').fill(run.company)
    await pick(page, 'Industry', 'automotive')
    await pick(page, 'State', 'Kerala')
    await page.getByLabel('City').fill('Kochi')
    await shot(page, FLOW, 'signup-workspace')
    await page.getByRole('button', { name: /Continue/ }).click()

    await expect(page.getByRole('heading', { name: 'Choose your plan' })).toBeVisible()
    // SaaS: Free is the default plan, with the full trial first.
    await expect(page.getByText('Free forever').first()).toBeVisible()
    await shot(page, FLOW, 'signup-plan')
    await page.getByRole('button', { name: /Continue/ }).click()

    await expect(page.getByText(run.company).first()).toBeVisible()
    await shot(page, FLOW, 'signup-review')
    await page.getByRole('button', { name: /Create free account/ }).click()
    await expect(page).toHaveURL(/\/setup$/, { timeout: 30_000 })
    await expect(page.getByRole('heading', { name: 'Where do your people work?' })).toBeVisible()
    await shot(page, FLOW, 'setup-landing')
  })

  test('1.1b branch setup: one branch on the company, one under a separate company', async ({ page }) => {
    const run = loadRun()
    // The browser context of 1.1 is gone: sign in, then open the setup step.
    await login(page, run.people.admin.email, run.password)
    await page.goto('/setup')
    await expect(page.getByRole('heading', { name: 'Where do your people work?' })).toBeVisible()
    await page.getByRole('button', { name: /Add another branch/ }).click()
    await page.getByLabel('Branch name').last().fill('QA Workshop Kannur')
    await page.getByLabel('City').last().fill('Kannur')
    await page.getByText('A separate company').last().click()
    await page.getByLabel('Company name').last().fill('QA Motors Kannur')
    await page.getByLabel('PAN').last().fill('aaacq1234k')
    await expect(page.getByLabel('PAN').last()).toHaveValue('AAACQ1234K')
    await shot(page, FLOW, 'setup-two-branches')
    await page.getByRole('button', { name: 'Save branches' }).click()
    await expect(page).toHaveURL(/\/settings\/quick-setup/, { timeout: 30_000 })

    // Saved as asked: Head Office on the organisation's details, Kannur on its own company.
    const branches = await page.evaluate(async () => {
      const token = JSON.parse(localStorage.getItem('hrms-auth')).state.token
      const r = await fetch('/api/branches', { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } })
      return (await r.json()).data.map((b) => ({ name: b.name, business_id: b.business_id }))
    })
    expect(branches.find((b) => b.name === 'Head Office').business_id).toBeNull()
    expect(branches.find((b) => b.name === 'QA Workshop Kannur').business_id).not.toBeNull()
    await shot(page, FLOW, 'quick-setup-landing')
  })

  test('1.2 the new admin can sign out and sign in again', async ({ browser, as }) => {
    const run = loadRun()
    const context = await browser.newContext()
    const page = await context.newPage()
    await login(page, run.people.admin.email, run.password)
    await expect(page.getByRole('link', { name: 'Dashboard' }).first()).toBeVisible()
    await shot(page, FLOW, 'admin-dashboard')
    await context.close()
    await as('admin') // caches the session for the next steps
  })

  test('1.3 industry template: signup already seeded it, re-applying is idempotent', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/settings/quick-setup')
    await expect(page.getByRole('heading', { name: 'Industry starter templates' })).toBeVisible()
    await page.getByRole('button', { name: 'Apply automotive template' }).click()
    await expect(page.getByText('Template applied')).toBeVisible()
    await expect(page.getByText(/already there/).first()).toBeVisible()
    await shot(page, FLOW, 'quick-setup-applied')
  })

  test('1.4 add a second branch', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/settings/branches')
    await page.getByRole('button', { name: 'Add branch' }).click()
    const dlg = page.getByRole('dialog', { name: 'New branch' })
    await dlg.getByLabel('Branch name').fill('QA Showroom Edappally')
    await dlg.getByLabel('City').fill('Kochi')
    await submitAndWait(page, dlg.getByRole('button', { name: 'Create branch' }), '/branches')
    await expect(page.getByRole('heading', { name: 'QA Showroom Edappally' })).toBeVisible()
    await shot(page, FLOW, 'branches')
  })

  test('1.5 add a department and a designation', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/departments')
    await page.getByRole('button', { name: 'Add department' }).click()
    const dlg = page.getByRole('dialog', { name: 'New department' })
    await dlg.getByLabel('Department name').fill('QA Training')
    await submitAndWait(page, dlg.getByRole('button', { name: 'Create department' }), '/departments')
    await expect(page.getByRole('cell', { name: /QA Training/ })).toBeVisible()
    await shot(page, FLOW, 'departments')

    await go(page, '/designations')
    await page.getByRole('button', { name: 'Add designation' }).click()
    const d2 = page.getByRole('dialog', { name: 'New designation' })
    await d2.getByLabel('Job title').fill('QA Trainer')
    await pick(d2, 'Department', 'QA Training')
    await d2.getByRole('button', { name: /L2/ }).click()
    await submitAndWait(page, d2.getByRole('button', { name: 'Create designation' }), '/designations')
    await expect(page.getByRole('cell', { name: 'QA Trainer' })).toBeVisible()
    await shot(page, FLOW, 'designations')
  })

  test('1.6 add a shift', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/settings/shifts')
    await page.getByRole('button', { name: 'Add shift' }).click()
    const dlg = page.getByRole('dialog', { name: 'New shift' })
    await dlg.getByLabel('Shift name').fill('QA General')
    // 12-hour pickers: hour, minute, AM/PM.
    await dlg.getByLabel('Starts at hour').selectOption('9')
    await dlg.getByLabel('Starts at minute').selectOption('0')
    await dlg.getByRole('group', { name: 'Starts at' }).getByRole('button', { name: 'AM' }).click()
    await dlg.getByLabel('Ends at hour').selectOption('6')
    await dlg.getByLabel('Ends at minute').selectOption('0')
    await dlg.getByRole('group', { name: 'Ends at' }).getByRole('button', { name: 'PM' }).click()
    // Owner may be viewing "All branches": then Branch starts empty and must be chosen.
    if (!(await dlg.getByRole('combobox', { name: 'Branch' }).innerText()).trim()) await pick(dlg, 'Branch', 'Head Office')
    await submitAndWait(page, dlg.getByRole('button', { name: 'Create shift' }), '/shifts')
    await expect(page.getByRole('heading', { name: 'QA General' })).toBeVisible()
    await shot(page, FLOW, 'shifts')
  })

  test('1.7 add holidays', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/shifts/holidays')
    // Dynamic dates (today+14 / +45) so the suite works on any day; leave flows use days +1..+9 and avoid them.
    for (const [name, date] of [['QA Festival One', daysAhead(14)], ['QA Festival Two', daysAhead(45)]]) {
      await page.getByRole('button', { name: 'Add holiday' }).first().click()
      const dlg = page.getByRole('dialog', { name: 'Add holiday' })
      await dlg.getByLabel('Holiday name').fill(name)
      await dlg.locator('input[type=date]').fill(date)
      await submitAndWait(page, dlg.getByRole('button', { name: 'Add holiday' }), '/holidays')
    }
    // The calendar opens on the current month; page forward until the first holiday shows.
    for (let i = 0; i < 3 && !(await page.getByText('QA Festival One').first().isVisible()); i++) {
      await page.getByRole('button', { name: 'Next month' }).click()
    }
    await expect(page.getByText('QA Festival One').first()).toBeVisible()
    saveRun({ holidays: [daysAhead(14), daysAhead(45)] })
    await shot(page, FLOW, 'holidays')
  })

  test('1.8 add a leave type', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/leaves/settings')
    await page.getByRole('button', { name: 'Add leave type' }).click()
    const dlg = page.getByRole('dialog', { name: 'New leave type' })
    await dlg.getByRole('textbox', { name: /^Name/ }).fill('QA Study Leave')
    await dlg.getByLabel('Code').fill('QSL')
    await submitAndWait(page, dlg.getByRole('button', { name: 'Save' }), '/leave-types')
    await expect(page.getByText('QA Study Leave')).toBeVisible()
    await shot(page, FLOW, 'leave-types')
  })

  test('1.9 payroll settings: salary components and statutory rules', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/payroll/settings')
    await expect(page.getByRole('heading', { name: 'Pay settings' })).toBeVisible()
    await page.getByRole('button', { name: 'Add component' }).click()
    const dlg = page.getByRole('dialog', { name: 'New pay component' })
    await dlg.getByRole('textbox', { name: /^Name/ }).fill('QA Fuel Allowance')
    await dlg.getByLabel('Code').fill('QFUEL')
    await submitAndWait(page, dlg.getByRole('button', { name: 'Save' }), '/salary-components')
    await expect(page.getByText('QA Fuel Allowance')).toBeVisible()
    await shot(page, FLOW, 'pay-components')
    await page.getByRole('button', { name: 'Statutory rules' }).click()
    await expect(page.getByRole('heading', { name: 'Provident Fund' })).toBeVisible()
    await expect(page.getByRole('heading', { name: "Employees' State Insurance" })).toBeVisible()
    await shot(page, FLOW, 'statutory-rules')
    await page.getByRole('button', { name: 'Overtime' }).click()
    await shot(page, FLOW, 'overtime-rules')
  })

  test('1.10 Users page: create the HR user', async ({ as }) => {
    const { page } = await as('admin')
    const run = loadRun()
    const hr = run.people.hr
    await go(page, '/settings/users')
    await page.getByRole('button', { name: 'Add user' }).click()
    const dlg = page.getByRole('dialog', { name: 'Add user' })
    await dlg.getByRole('button', { name: /System user/ }).click()
    await dlg.getByLabel('Full name').fill(hr.name)
    await dlg.getByLabel('Email').fill(hr.email)
    await dlg.getByPlaceholder('Min 8 characters, letters & numbers').fill(TEMP_PASSWORD) // BUG QA-01: label not linked
    await pick(dlg, 'Role', 'HR', { exact: true })
    // QA-03: leaving Home branch blank gives a branch-scoped HR user zero branches (cannot add employees).
    await pick(dlg, 'Home branch', 'Head Office', { exact: true })
    await submitAndWait(page, dlg.getByRole('button', { name: 'Create user' }), '/users')
    await expect(page.getByText(hr.email)).toBeVisible()
    await rememberLogin(saveRun, loadRun, 'hr')
    await shot(page, FLOW, 'users-hr-created')
  })

  test('1.11 HR user signs in (forced password change) and sees the HR menu', async ({ as }) => {
    const { page } = await as('hr')
    await expect(page.getByRole('link', { name: 'Employees' }).first()).toBeVisible()
    await shot(page, FLOW, 'hr-dashboard')
  })
})
