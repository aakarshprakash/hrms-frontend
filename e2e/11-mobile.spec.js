import { devices } from '@playwright/test'
import { test, expect } from './helpers/fixtures.js'
import { loadRun } from './helpers/run.js'
import { login } from './helpers/auth.js'
import { shot } from './helpers/shot.js'
import { go } from './helpers/ui.js'
import { nextWorkingDay } from './helpers/dates.js'

const FLOW = '11-mobile'
const PHONE = { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } }

const fitsScreen = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

/** If the navigation drawer is open, tap the dark area to close it (no-op since QA-09 was fixed). */
const closeDrawer = async (page) => {
  const overlay = page.locator('div.fixed.inset-0.z-20')
  await page.waitForLoadState('networkidle').catch(() => {})
  if (await overlay.isVisible().catch(() => false)) await overlay.click({ position: { x: 360, y: 500 } })
  await expect(overlay).toBeHidden()
}
/** Open a page on the phone and get past the drawer. */
const open = async (page, url) => { await go(page, url); await closeDrawer(page) }

test.describe('Phone viewport 390x844', () => {
  // Regression for QA-09 (fixed): the drawer used to start open on phones.
  test('M.0 QA-09: after signing in on a phone the page is usable (navigation drawer starts closed)', async ({ as }) => {
    const { page } = await as('emp1', PHONE)
    await go(page, '/dashboard')
    await shot(page, FLOW, 'drawer-closed-on-load')
    await expect(page.locator('div.fixed.inset-0.z-20')).toBeHidden({ timeout: 3000 })
  })

  test('M.1 employee signs in on a phone (login form fits the screen)', async ({ browser }) => {
    const run = loadRun()
    const ctx = await browser.newContext(PHONE)
    const page = await ctx.newPage()
    await page.goto('/login')
    await fitsScreen(page)
    await shot(page, FLOW, 'login')
    await login(page, run.people.emp1.email, run.password)
    await expect(page).toHaveURL(/\/dashboard/)
    await closeDrawer(page)
    await fitsScreen(page)
    await shot(page, FLOW, 'dashboard')
    await ctx.close()
  })

  test('M.2 punch in on the phone', async ({ as }) => {
    const { page } = await as('manager', PHONE)
    await open(page, '/attendance')
    await expect(page.getByRole('heading', { name: 'My attendance' })).toBeVisible()
    await fitsScreen(page)
    await page.getByRole('button', { name: 'Check in' }).click()
    await expect(page.getByRole('button', { name: 'Check out' })).toBeVisible()
    await shot(page, FLOW, 'punched-in')
  })

  test('M.3 apply for leave on the phone', async ({ as }) => {
    const { page } = await as('emp1', PHONE)
    await open(page, '/leaves')
    await page.getByRole('button', { name: 'Apply leave' }).first().click()
    const dlg = page.getByRole('dialog', { name: 'Apply for leave' })
    await dlg.getByRole('button', { name: /Casual Leave/ }).click()
    const date = nextWorkingDay(7)
    await dlg.locator('input[type=date]').first().fill(date)
    await dlg.locator('input[type=date]').last().fill(date)
    await dlg.getByPlaceholder(/A line for your approver/).fill('QA phone leave')
    await shot(page, FLOW, 'apply-leave-form')
    await dlg.getByRole('button', { name: /Submit request/ }).click()
    await expect(dlg).toBeHidden()
    await expect(page.getByText('Pending').first()).toBeVisible()
    await fitsScreen(page)
  })

  test('M.4 manager approves from the phone inbox', async ({ as }) => {
    const { page } = await as('manager', PHONE)
    await open(page, '/approvals?tab=leave')
    const card = page.getByText('QA phone leave').locator('xpath=ancestor::div[.//button[normalize-space()="Approve"]][1]')
    await expect(card).toBeVisible()
    await fitsScreen(page)
    await shot(page, FLOW, 'approvals-inbox')
    await card.getByRole('button', { name: 'Approve' }).click()
    await expect(page.getByText('QA phone leave')).toBeHidden()
    await shot(page, FLOW, 'approved')
  })
})
