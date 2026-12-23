import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from './helpers/fixtures.js'
import { loadRun, saveRun, renewPerson, STATE_DIR } from './helpers/run.js'
import { rememberLogin, TEMP_PASSWORD } from './helpers/auth.js'
import { shot } from './helpers/shot.js'
import { go, pick, confirmStepUp } from './helpers/ui.js'
import { addEmployee } from './helpers/people.js'

const FLOW = '02-employee-onboarding'
// Smallest valid one-page PDF (server checks the real file type; .txt is rejected).
const MINIMAL_PDF = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R/Size 4>>\n%%EOF'

test.describe('Flow 2: employee onboarding', () => {
  test('2.1 Owner adds the reporting manager (wizard) and gives the login the Manager role', async ({ as }) => {
    const { page } = await as('admin')
    renewPerson('manager')
    const run = loadRun()
    const m = run.people.manager
    const { id, password } = await addEmployee(page, {
      first: m.first, last: m.last, email: m.email, code: m.code,
      department: 'Sales', designation: 'Sales Manager', shift: 'QA General',
      phone: '9847000001', dob: '1988-04-12', gender: 'Female', role: 'Manager',
    })
    await expect(page.getByText(m.email).first()).toBeVisible() // credentials card
    await shot(page, FLOW, 'manager-created')
    const r = loadRun(); r.people.manager.employeeId = id; saveRun({ people: r.people })
    rememberLogin(saveRun, loadRun, 'manager', password)
    // The role chosen on wizard step 4 shows on Users.
    await go(page, '/settings/users')
    await page.getByPlaceholder(/Search/i).first().fill(m.email).catch(() => {})
    const row = page.getByRole('row', { name: new RegExp(m.email.replace(/[+.]/g, '\\$&')) })
    await expect(row.getByText('Manager', { exact: true })).toBeVisible()
    await shot(page, FLOW, 'manager-role-set')
  })

  test('2.2 HR adds employee 1 reporting to the manager (wizard, login)', async ({ as }) => {
    renewPerson('emp1')
    const { page } = await as('hr')
    const run = loadRun()
    const e = run.people.emp1
    const { id, password } = await addEmployee(page, {
      first: e.first, last: e.last, email: e.email, code: e.code,
      department: 'Sales', designation: 'Sales Executive', manager: run.people.manager.name, shift: 'QA General',
      phone: '9847000002', dob: '1995-08-20', gender: 'Male',
    })
    await shot(page, FLOW, 'emp1-created')
    const r = loadRun(); r.people.emp1.employeeId = id; saveRun({ people: r.people })
    rememberLogin(saveRun, loadRun, 'emp1', password)
  })

  test('2.3 employee 2: wizard without a login, then "Create login" on the profile', async ({ as }) => {
    renewPerson('emp2')
    const hr = await as('hr')
    const run = loadRun()
    const e = run.people.emp2
    const { id } = await addEmployee(hr.page, {
      first: e.first, last: e.last, email: e.email, code: e.code,
      department: 'Sales', designation: 'Sales Executive', manager: run.people.manager.name, shift: 'QA General',
      phone: '9847000003', gender: 'Male', login: false,
    })
    const r = loadRun(); r.people.emp2.employeeId = id; saveRun({ people: r.people })

    const { page } = await as('admin')
    await go(page, `/employees/${id}`)
    await page.getByRole('button', { name: 'Create login' }).click()
    const dlg = page.getByRole('dialog', { name: /Create login for/ })
    await dlg.getByRole('button', { name: /I.ll type one/ }).click()
    await dlg.locator('input').first().fill(TEMP_PASSWORD) // QA-01: label not linked
    await dlg.getByRole('button', { name: 'Create login' }).click()
    await confirmStepUp(page, run.password)
    await expect(page.getByText(/A login was created for/)).toBeVisible()
    await shot(page, FLOW, 'emp2-login-created')
    rememberLogin(saveRun, loadRun, 'emp2')
  })

  test('2.4 HR fills bank and statutory details; they show on the profile', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    await go(page, `/employees/${people.emp1.employeeId}/edit`)
    await page.getByLabel('Bank Name').fill('QA Test Bank')
    await page.getByLabel('Bank Branch').fill('Kochi Main')
    await page.getByLabel('Account Number').fill('900011112222')
    await page.getByLabel('IFSC / Routing Code').fill('QATB0000001')
    await page.getByLabel('UAN (PF)').fill('100200300400')
    await page.getByLabel('PAN / Tax ID').fill('ABCDE1234F')
    await shot(page, FLOW, 'edit-bank-statutory')
    await page.getByRole('button', { name: /Save|Update/ }).first().click()
    await expect(page).toHaveURL(new RegExp(`/employees/${people.emp1.employeeId}$`))
    await expect(page.getByText('900011112222')).toBeVisible()
    await expect(page.getByText('QATB0000001')).toBeVisible()
    await shot(page, FLOW, 'profile-bank')
  })

  test('2.5 HR uploads a document to the profile', async ({ as }) => {
    const { page } = await as('hr')
    const { people } = loadRun()
    const file = path.join(STATE_DIR, 'qa-offer-letter.pdf')
    fs.writeFileSync(file, MINIMAL_PDF)
    await go(page, `/employees/${people.emp1.employeeId}`)
    await page.getByRole('main').getByRole('button', { name: 'Documents' }).click()
    await page.locator('input[type=file][accept*=".pdf"]').setInputFiles(file)
    await expect(page.getByText('qa-offer-letter.pdf')).toBeVisible()
    await shot(page, FLOW, 'document-uploaded')
  })

  test('2.6 employee list filters survive opening a profile and coming back', async ({ as }) => {
    const { page } = await as('hr')
    const run = loadRun()
    await go(page, '/employees')
    await page.getByPlaceholder('Search by name, employee code or email').fill(run.people.emp1.first)
    await pick(page, page.getByRole('combobox').first(), 'Sales')
    await expect(page.getByText(run.people.emp1.name)).toBeVisible()
    await expect(page.getByText(run.people.manager.name)).toBeHidden()
    const listUrl = page.url()
    await shot(page, FLOW, 'list-filtered')
    await page.getByText(run.people.emp1.name).first().click()
    await expect(page).toHaveURL(/\/employees\/\d+$/)
    await page.getByRole('button', { name: 'All Employees' }).click()
    await expect(page).toHaveURL(listUrl)
    await expect(page.getByPlaceholder('Search by name, employee code or email')).toHaveValue(run.people.emp1.first)
    await expect(page.getByText(run.people.manager.name)).toBeHidden()
    // browser Back must also keep the filter
    await page.getByText(run.people.emp1.name).first().click()
    await page.goBack()
    await expect(page.getByPlaceholder('Search by name, employee code or email')).toHaveValue(run.people.emp1.first)
    await shot(page, FLOW, 'list-filter-restored')
  })

  test('2.7 the three new logins can sign in (forced password change)', async ({ as }) => {
    for (const key of ['manager', 'emp1', 'emp2']) {
      const { page } = await as(key)
      await expect(page.getByRole('link', { name: 'Dashboard' }).first()).toBeVisible()
      await shot(page, FLOW, `${key}-first-login`)
    }
  })
})
