import fs from 'node:fs'
import zlib from 'node:zlib'
import { test, expect } from './helpers/fixtures.js'
import { loadRun, saveRun } from './helpers/run.js'
import { openAs } from './helpers/auth.js'
import { shot } from './helpers/shot.js'
import { go, api, pick } from './helpers/ui.js'
import { addEmployee } from './helpers/people.js'
import { prevMonth, nextWorkingDay } from './helpers/dates.js'

/**
 * Flow 13: payroll and attendance scenarios with amounts worked out by hand.
 *
 * All in branch "QA Workshop Kannur" (a separate company from setup), previous month, 30-day pay basis,
 * days with no record paid, 3 late marks = half a day's loss of pay.
 *
 *   Lata  Basic 12,000 + HRA 40% of basic (4,800). 3 late, 1 half day, 1 absent -> LOP 0.5 + 1 + 0.5 = 2 days, paid 28/30.
 *         Basic 12,000 x 28/30 = 11,200.00 | HRA 4,800 x 28/30 = 4,480.00
 *         Overtime 4 h approved: 12,000 / (26 x 8) x 4 x 2.0 = 461.54 (rule multiplier 2, copied from Head Office)
 *         Incentive 2,000 (not pro-rated) | Gross 18,141.54
 *         PF 12% of earned basic 11,200 = 1,344 | ESI 0.75% of 18,141.54 = 136.06 -> 137 (rounded up)
 *         PT 0 (Kerala charges PT in August and February only) | Net 18,141.54 - 1,481 = 16,660.54
 *   Jo    joined on the 16th, Basic 15,000: employed (days in month - 15) of 30 pay days.
 *         November: 15/30 -> Basic 7,500 | PF 900 | ESI 56.25 -> 57 | Net 6,543
 */
const FLOW = '13-payroll-attendance-scenarios'
const KANNUR = 'QA Workshop Kannur'
const pm = prevMonth()
const daysInPm = new Date(pm.year, pm.month, 0).getDate()
const iso = (d) => `${pm.year}-${String(pm.month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
// Kannur's weekly off is Sunday: working days of last month, from the 2nd.
const workDays = Array.from({ length: daysInPm }, (_, i) => i + 1)
  .filter((d) => d >= 2 && new Date(pm.year, pm.month - 1, d).getDay() !== 0).map(iso)
const [LATE1, LATE2, LATE3, HALF, ABSENT, OT_DAY] = workDays
const rupee = (n) => n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })

/** The entries of a .xlsx (a zip) as text, keyed by path: enough to read sheet names and cells. */
function unzip(file) {
  const buf = fs.readFileSync(file)
  const out = {}
  let eocd = buf.length - 22
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--
  let p = buf.readUInt32LE(eocd + 16)
  for (let n = buf.readUInt16LE(eocd + 10); n > 0; n--) {
    const method = buf.readUInt16LE(p + 10)
    const size = buf.readUInt32LE(p + 20)
    const nameLen = buf.readUInt16LE(p + 28)
    const extra = buf.readUInt16LE(p + 30)
    const comment = buf.readUInt16LE(p + 32)
    const local = buf.readUInt32LE(p + 42)
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen)
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28)
    const raw = buf.subarray(start, start + size)
    out[name] = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString('utf8')
    p += 46 + nameLen + extra + comment
  }
  return out
}

async function kannur(page) {
  const { json } = await api(page, 'GET', 'branches')
  return json.data.find((b) => b.name === KANNUR)
}

async function component(page, branchId, name) {
  const { json } = await api(page, 'GET', `salary-components?branch_id=${branchId}&per_page=200`)
  const list = json.data?.data ?? json.data
  const c = list.find((x) => x.name === name && Number(x.branch_id) === Number(branchId))
  expect(c, `component ${name} in ${KANNUR}`).toBeTruthy()
  return c
}

async function markOn(page, date, who, statusLabel) {
  await page.getByLabel('Date', { exact: true }).fill(date)
  await page.getByPlaceholder('Search by name or code').fill(who)
  const row = page.getByRole('row', { name: new RegExp(who) })
  await expect(row).toBeVisible()
  await row.getByRole('button', { name: 'Mark' }).click()
  await page.getByRole('menuitem', { name: new RegExp(`^${statusLabel}`) }).click()
  const confirm = page.getByRole('alertdialog')
  if (await confirm.isVisible().catch(() => false)) await confirm.getByRole('button', { name: /^Mark / }).click()
  await expect(row.getByText(statusLabel, { exact: true })).toBeVisible()
}

const approvalCard = (page, text) =>
  page.getByText(text).first().locator('xpath=ancestor::div[.//button[normalize-space()="Approve"]][1]')

test.describe('Flow 13: payroll and attendance scenarios (hand-checked amounts)', () => {
  test('13.1 owner sets the Kannur rules: 3 late marks = half day, unrecorded days paid', async ({ as }) => {
    const { page } = await as('admin')
    await go(page, '/settings/branches')
    // The innermost block holding both the branch's heading and an Edit button: its card.
    const card = page.locator('div').filter({ has: page.getByRole('heading', { name: KANNUR, exact: true }) })
      .filter({ has: page.getByRole('button', { name: 'Edit' }) }).last()
    await card.getByRole('button', { name: 'Edit' }).click()
    const dlg = page.getByRole('dialog', { name: new RegExp(`^Edit ${KANNUR}`) })
    await dlg.getByLabel('Late marks per half-day cut').fill('3')
    await dlg.getByRole('combobox', { name: 'Day with no punch and no leave' }).click()
    await page.getByRole('option', { name: 'Paid', exact: true }).click()
    await shot(page, FLOW, 'kannur-rules')
    await dlg.getByRole('button', { name: 'Save changes' }).click()
    await expect(dlg).toBeHidden()
    const b = await kannur(page)
    expect(Number(b.attendance_settings.late_marks_per_half_day)).toBe(3)
    expect(b.attendance_settings.missing_day_policy).toBe('paid')
    expect(Number(b.payroll_days_in_month)).toBe(30)
  })

  test('13.2 owner adds two Kannur staff (wizard) and their salaries', async ({ as }) => {
    const { page } = await as('admin')
    const run = loadRun()
    const n = Date.now().toString(36).slice(-5) // unique per attempt, so the step can be re-run on the same company
    const people = {
      k1: { key: 'k1', first: 'Lata', last: `Late${n}`, email: `qa.k1+${run.stamp}${n}@example.test`, code: `QK1${n}`.toUpperCase() },
      k2: { key: 'k2', first: 'Jo', last: `Joiner${n}`, email: `qa.k2+${run.stamp}${n}@example.test`, code: `QK2${n}`.toUpperCase() },
    }
    for (const p of Object.values(people)) p.name = `${p.first} ${p.last}`
    const k1 = await addEmployee(page, { ...people.k1, branch: KANNUR, joined: '2026-10-01', role: 'Employee' })
    const k2 = await addEmployee(page, { ...people.k2, branch: KANNUR, joined: iso(16), role: 'Employee' })
    Object.assign(people.k1, { employeeId: k1.id, firstPassword: k1.password })
    Object.assign(people.k2, { employeeId: k2.id, firstPassword: k2.password })
    saveRun({ people: { ...loadRun().people, ...people } })

    // Set-up (the salary screens are covered by flow 3): Lata Basic 12,000 + HRA 40% of basic; Jo Basic 15,000.
    const b = await kannur(page)
    const basic = await component(page, b.id, 'Basic')
    const hra = await component(page, b.id, 'House Rent Allowance')
    for (const [employee_id, component_id, amount, effective_from] of [
      [k1.id, basic.id, 12000, '2026-10-01'], [k1.id, hra.id, 40, '2026-10-01'], [k2.id, basic.id, 15000, iso(16)],
    ]) {
      const r = await api(page, 'POST', 'salary-structures', { employee_id, component_id, amount, effective_from })
      expect(r.status, JSON.stringify(r.json)).toBe(201)
    }
    await go(page, `/employees/${k1.id}/salary`)
    await expect(page.getByText('40% of basic')).toBeVisible()
    await expect(page.getByText(rupee(16800)).first()).toBeVisible() // monthly gross 12,000 + 4,800
    await shot(page, FLOW, 'lata-salary')
  })

  test('13.3 Lata is marked late 3 times, a half day and an absence (Team attendance)', async ({ as }) => {
    const { page } = await as('admin')
    const { people } = loadRun()
    await go(page, '/attendance/manage')
    await expect(page.getByRole('heading', { name: 'Team attendance' })).toBeVisible()
    await pick(page, 'Branch', KANNUR, { exact: true })
    for (const d of [LATE1, LATE2, LATE3]) await markOn(page, d, people.k1.name, 'Late')
    await markOn(page, HALF, people.k1.name, 'Half day')
    await markOn(page, ABSENT, people.k1.name, 'Absent')
    await shot(page, FLOW, 'lata-absent-marked')
  })

  test('13.4 overtime (4 h) and an incentive (2,000) for Lata go through approval', async ({ as }) => {
    const { page } = await as('admin')
    const { people } = loadRun()
    const b = await kannur(page)
    // Set-up: the requests themselves; the approvals below are what is under test.
    const ot = await api(page, 'POST', 'overtime-requests', { employee_id: people.k1.employeeId, date: OT_DAY, hours: 4, reason: 'QA13 stock audit overtime' })
    expect(ot.status, JSON.stringify(ot.json)).toBeLessThan(300)
    const inc = await component(page, b.id, 'Sales Incentive')
    const r = await api(page, 'POST', 'incentives', { year: pm.year, month: pm.month, component_id: inc.id,
      lines: [{ employee_id: people.k1.employeeId, amount: 2000, note: 'QA13 four vehicles' }] })
    expect(r.status, JSON.stringify(r.json)).toBeLessThan(300)

    // Lata has no reporting manager (the flow's only step) and the Owner entered it: approved on the spot.
    if (ot.json.data.status === 'pending') {
      await go(page, '/approvals?tab=overtime')
      await approvalCard(page, 'QA13 stock audit overtime').getByRole('button', { name: 'Approve' }).click()
      await expect(page.getByText('QA13 stock audit overtime')).toBeHidden()
    } else {
      expect(ot.json.data.status).toBe('approved')
    }

    if (!/added and approved/i.test(r.json.message ?? '')) {
      await go(page, '/approvals?tab=incentive')
      await approvalCard(page, 'QA13 four vehicles').getByRole('button', { name: 'Approve' }).click()
      await expect(page.getByText('QA13 four vehicles')).toBeHidden()
    }
    await go(page, '/payroll/incentives')
    await shot(page, FLOW, 'incentives')
  })

  test('13.5 Kannur payroll: payslips match the hand calculation to the paisa', async ({ as }) => {
    const { page } = await as('admin')
    const { people } = loadRun()
    const b = await kannur(page)
    const runs = await api(page, 'GET', `payroll-runs?branch_id=${b.id}&year=${pm.year}&per_page=100`)
    const list = runs.json.data?.data ?? runs.json.data ?? []
    let run = list.find((x) => Number(x.branch_id) === b.id && Number(x.month) === pm.month && Number(x.year) === pm.year)
    if (!run) {
      const created = await api(page, 'POST', 'payroll-runs', { branch_id: b.id, month: pm.month, year: pm.year })
      expect(created.status, JSON.stringify(created.json)).toBeLessThan(300)
      run = Array.isArray(created.json.data) ? created.json.data[0] : created.json.data
    }
    await go(page, `/payroll/runs/${run.id}`)
    await page.getByRole('button', { name: 'Process payroll' }).click()
    await expect(page.getByText(/Step 2/)).toBeVisible({ timeout: 60_000 })
    await shot(page, FLOW, 'kannur-run-processed')

    const lata = page.getByRole('row', { name: new RegExp(people.k1.name) })
    await expect(lata.getByRole('cell').nth(2)).toHaveText(/^2(\.0+)?$/) // LOP days: 0.5 + 1 + 0.5
    await lata.click()
    const d1 = page.getByRole('dialog', { name: new RegExp(people.k1.name) })
    // Earnings at the monthly rate, then loss of pay (16,800 ÷ 30 × 2) as a deduction; PF on earned basic 11,200, ESI on 18,141.54.
    for (const amount of [12000, 4800, 461.54, 2000, 19261.54, 1120, 1344, 137, 16660.54]) await expect(d1).toContainText(rupee(amount))
    await shot(page, FLOW, 'payslip-lata')
    await page.keyboard.press('Escape')
    await expect(d1).toBeHidden()

    const employed = daysInPm - 15
    const joBasic = Math.round((15000 * Math.min(30, employed)) / 30 * 100) / 100
    const joPf = Math.round(joBasic * 0.12)
    const joEsi = Math.ceil(joBasic * 0.0075)
    await page.getByRole('row', { name: new RegExp(people.k2.name) }).click()
    const d2 = page.getByRole('dialog', { name: new RegExp(people.k2.name) })
    for (const amount of [joBasic, joPf, joEsi, joBasic - joPf - joEsi]) await expect(d2).toContainText(rupee(amount))
    await shot(page, FLOW, 'payslip-jo')
  })

  test('13.6 daily attendance Excel: a summary tab, then one tab per day', async ({ as }) => {
    const { page } = await as('admin')
    const { people } = loadRun()
    await go(page, `/attendance/reports?type=daily&from=${iso(1)}&to=${iso(daysInPm)}`)
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel', exact: true }).click()])
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/)
    const file = await download.path()
    const x = unzip(file)
    const names = [...x['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1])
    expect(names[0]).toBe('Summary')
    expect(names).toHaveLength(daysInPm + 1)
    // Day N is sheet N+1 (after Summary): Lata shows as Late on her first late day.
    const sheet = x[`xl/worksheets/sheet${Number(LATE1.slice(-2)) + 1}.xml`]
    expect(sheet).toContain(people.k1.first)
    expect(sheet).toContain('<t>Late</t>')
    fs.copyFileSync(file, `../docs/qa/screens/${FLOW}-daily-attendance.xlsx`)
    await shot(page, FLOW, 'reports-daily')
  })

  test('13.7 team coverage: the approver is warned when a leave takes Sales below its minimum', async ({ as }) => {
    const admin = await as('admin')
    await go(admin.page, '/attendance/coverage')
    await admin.page.getByRole('button', { name: 'Minimum staffing' }).click()
    await admin.page.getByRole('button', { name: 'Add minimum', exact: true }).click()
    const dlg = admin.page.getByRole('dialog', { name: 'Add minimum staffing' })
    await pick(dlg, 'Branch', 'Head Office', { exact: true })
    await pick(dlg, 'Department', 'Sales', { exact: true })
    await dlg.getByLabel('Minimum people at work').fill('2') // manager + emp1: the active Sales people at Head Office
    await dlg.getByRole('button', { name: 'Save' }).click()
    await expect(dlg).toBeHidden()
    await shot(admin.page, FLOW, 'coverage-rule')

    const date = nextWorkingDay(5)
    const emp = await as('emp1')
    await go(emp.page, '/leaves')
    await emp.page.getByRole('button', { name: 'Apply leave' }).first().click()
    const apply = emp.page.getByRole('dialog', { name: 'Apply for leave' })
    await apply.getByRole('button', { name: /Loss of Pay/ }).click() // unpaid: never short of balance, so the step can be re-run
    await apply.locator('input[type=date]').first().fill(date)
    await apply.locator('input[type=date]').last().fill(date)
    await apply.getByPlaceholder(/A line for your approver/).fill('QA13 coverage check')
    await apply.getByRole('button', { name: /Submit request/ }).click()
    await expect(apply).toBeHidden()

    const mgr = await as('manager')
    await go(mgr.page, '/approvals?tab=leave')
    const card = approvalCard(mgr.page, 'QA13 coverage check')
    await expect(card).toContainText('Team coverage')
    await expect(card.getByText(/would have 1 of the minimum 2/)).toHaveCount(1) // once, however many times it was set up
    await shot(mgr.page, FLOW, 'coverage-warning-on-approval')
    // Decline it so the employee's balance is left for other flows; a rejection needs a reason.
    await card.getByRole('button', { name: 'Reject' }).click()
    await mgr.page.getByPlaceholder(/Reason for rejecting/).fill('Sales is short that day')
    await card.getByRole('button', { name: 'Reject' }).click()
    await expect(mgr.page.getByText('QA13 coverage check')).toBeHidden()
  })

  test('13.8 geofence: refused far from the workshop, allowed at it; field sales punch anywhere and are tracked', async ({ browser, as }) => {
    const { page } = await as('admin')
    const { people } = loadRun()
    const b = await kannur(page)
    const SITE = { latitude: 11.8745, longitude: 75.3704 }
    // Set-up: the fence (its settings screen places the pin from a phone on the premises).
    { const r = await api(page, 'POST', `branches/${b.id}/geo-sites`, { name: 'Kannur Workshop', ...SITE, radius_m: 200 }); expect(r.status, JSON.stringify(r.json)).toBe(201) }
    { const r = await api(page, 'PUT', 'geofence/settings', { enabled: true, mode: 'block', require_location: true, default_radius: 200 }); expect(r.status, JSON.stringify(r.json)).toBe(200) }
    { const r = await api(page, 'POST', 'geofence/employees', { employee_ids: [people.k2.employeeId], mode: 'anywhere' }); expect(r.status, JSON.stringify(r.json)).toBe(200) }

    try {
      // Lata, about 9 km away: refused, with the distance.
      const far = await openAs(browser, 'k1', { geolocation: { latitude: 11.95, longitude: 75.43, accuracy: 15 }, permissions: ['geolocation'] })
      await go(far.page, '/attendance')
      await far.page.getByRole('button', { name: 'Check in' }).click()
      await expect(far.page.getByText(/km from Kannur Workshop/)).toBeVisible()
      await shot(far.page, FLOW, 'geofence-refused')
      await far.context.close()

      // At the workshop: checked in.
      const near = await openAs(browser, 'k1', { geolocation: { ...SITE, accuracy: 10 }, permissions: ['geolocation'] })
      await go(near.page, '/attendance')
      await near.page.getByRole('button', { name: 'Check in' }).click()
      await expect(near.page.getByRole('button', { name: 'Check out' })).toBeVisible()
      await shot(near.page, FLOW, 'geofence-inside')
      await near.context.close()

      // Jo is field sales: punches about 20 km away, recorded with the place and the GPS accuracy.
      const field = await openAs(browser, 'k2', { geolocation: { latitude: 12.05, longitude: 75.36, accuracy: 18 }, permissions: ['geolocation'] })
      await go(field.page, '/attendance')
      await field.page.getByRole('button', { name: 'Check in' }).click()
      await expect(field.page.getByRole('button', { name: 'Check out' })).toBeVisible()
      await field.context.close()

      const today = new Date().toLocaleDateString('en-CA')
      const log = await api(page, 'GET', `attendance/report/punches?from=${today}&to=${today}&branch_id=${b.id}`)
      const jo = log.json.data.rows.find((r) => r.name?.includes(people.k2.last))
      expect(jo, JSON.stringify(log.json).slice(0, 500)).toBeTruthy()
      expect(jo.geofence).toBe('Field (anywhere)')
      expect(jo.accuracy_m).toBe(18)
      expect(jo.map_url).toContain('12.05')
      await go(page, `/attendance/reports?type=punches&from=${today}&to=${today}`)
      await shot(page, FLOW, 'punch-log-field-staff')
    } finally {
      await api(page, 'PUT', 'geofence/settings', { enabled: false, mode: 'block', require_location: true, default_radius: 200 })
    }
  })
})
