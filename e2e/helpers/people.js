import { expect } from '@playwright/test'
import { go, pick } from './ui.js'

export const JOINING_DATE = '2026-10-01' // before last month, so the previous-month payroll covers a full month

/**
 * Drives the 4-step Add Employee wizard.
 * p: { first, last, email, code, department, designation, manager, shift, phone, dob, gender, role, login }
 * Returns { id, password } - the generated temporary password comes from the API response (shown on screen once).
 */
export async function addEmployee(page, p) {
  await go(page, '/employees/new')
  await expect(page.getByRole('heading', { name: 'Add Employee' })).toBeVisible()
  // Step 1: basic details
  await page.getByLabel('First Name').fill(p.first)
  await page.getByLabel('Last Name').fill(p.last)
  await page.getByLabel('Work Email').fill(p.email)
  await page.getByLabel('Employee Code').fill(p.code)
  await page.getByLabel('Date of Joining').fill(p.joined ?? JOINING_DATE)
  const branch = page.getByRole('combobox', { name: 'Branch' })
  // A branch asked for is always picked; otherwise only an empty one is filled (the owner's current branch is preselected).
  if ((await branch.count()) && (p.branch ? !(await branch.innerText()).includes(p.branch) : /Select branch/.test(await branch.innerText()))) {
    await pick(page, 'Branch', p.branch ?? 'Head Office')
  }
  await page.getByRole('button', { name: 'Next' }).click()
  // Step 2: job details
  await expect(page.getByRole('heading', { name: 'Job Details' })).toBeVisible()
  if (p.department) await pick(page, 'Department', p.department)
  if (p.designation) await pick(page, 'Designation', p.designation)
  if (p.manager) await pick(page, 'Reporting Manager', p.manager)
  if (p.shift) await pick(page, 'Shift', p.shift)
  await page.getByRole('button', { name: 'Next' }).click()
  // Step 3: personal
  await expect(page.getByRole('heading', { name: 'Personal Info' })).toBeVisible()
  if (p.phone) await page.getByLabel('Phone').fill(p.phone)
  if (p.dob) await page.getByLabel('Date of Birth').fill(p.dob)
  if (p.gender) await pick(page, 'Gender', p.gender)
  await page.getByRole('button', { name: 'Next' }).click()
  // Step 4: account & access (defaults: login on, auto-generated password, welcome email)
  await expect(page.getByRole('heading', { name: 'Account & Access' })).toBeVisible()
  if (p.login === false) await page.getByRole('switch', { name: /Create a login/ }).click()
  else if (p.role) await pick(page, 'Role', p.role, { exact: true })
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/employees') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Create employee' }).click(),
  ])
  expect(res.status(), 'POST /employees -> ' + (res.status() >= 300 ? await res.text() : 'ok')).toBeLessThan(300)
  const body = await res.json()
  await expect(page.getByText(/has been added!/)).toBeVisible()
  return { id: body.data.id, password: body.credentials?.password }
}
