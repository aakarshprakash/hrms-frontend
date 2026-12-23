import { test, expect } from './helpers/fixtures.js'
import { loadRun, saveRun } from './helpers/run.js'
import { shot } from './helpers/shot.js'
import { go, pick } from './helpers/ui.js'

const FLOW = '08-certificates'
const TEMPLATES = ['Salary certificate', 'Experience certificate']

test.describe('Flow 8: letters and certificates', () => {
  // QA-06 (fixed): the builder crashed while @tiptap/core and @tiptap/react were on different versions.
  test('8.1 HR builds both templates from ready-made letters and publishes them', async ({ as }) => {
    const { page } = await as('hr')
    for (const name of TEMPLATES) {
      await go(page, '/certificates/templates/new')
      await pick(page, 'Start from a ready template', name)
      const nameInput = page.getByPlaceholder('e.g. Experience certificate')
      await expect(nameInput).toHaveValue(name)
      await nameInput.fill(`QA ${name}`)
      await page.getByRole('button', { name: 'Save' }).click()
      await page.waitForURL(/\/certificates\/templates\/\d+\/edit/)
      await page.getByRole('button', { name: 'Publish' }).click()
      await expect(page.getByText(/Template published/)).toBeVisible()
    }
    await go(page, '/certificates')
    for (const name of TEMPLATES) await expect(page.getByText(`QA ${name}`).first()).toBeVisible()
    await shot(page, FLOW, 'templates-listed')
  })

  test('8.2 employee requests a salary certificate and an experience certificate', async ({ as }) => {
    const { page } = await as('emp1')
    await go(page, '/certificates')
    await page.getByRole('button', { name: 'Request a document' }).click()
    for (const name of TEMPLATES) {
      await page.getByRole('button', { name: new RegExp(`QA ${name}`) }).click()
      const dlg = page.getByRole('dialog', { name: new RegExp(`Request QA ${name}`) })
      await dlg.getByRole('button', { name: 'Send request' }).click()
      await expect(dlg).toBeHidden()
    }
    await expect(page.getByRole('row', { name: /QA Salary certificate/ })).toContainText(/pending/i)
    await shot(page, FLOW, 'employee-requested')
  })

  // QA-07 (fixed): the Pending requests tab now asks for all=1, so HR sees everyone's requests.
  test('8.3 HR sees the employee requests on the Pending requests tab and issues them', async ({ as }) => {
    const { page } = await as('hr')
    await go(page, '/certificates')
    await page.getByRole('button', { name: 'Pending requests' }).click()
    for (const name of TEMPLATES) {
      const row = page.getByRole('row', { name: new RegExp(`QA ${name}`) }).first()
      await expect(row).toBeVisible()
      await shot(page, FLOW, `hr-pending-${name.split(' ')[0].toLowerCase()}`)
      await row.getByRole('button', { name: 'Issue' }).click()
      await expect(page.getByText('Certificate issued.')).toBeVisible({ timeout: 30_000 })
      await expect(row).toBeHidden()
    }
  })

  test('8.4 employee finds both under My documents and downloads a PDF; the number verifies publicly', async ({ as, browser }) => {
    const { page } = await as('emp1')
    await go(page, '/certificates')
    await page.getByRole('button', { name: 'My documents' }).click()
    const rows = page.getByRole('row', { name: /CERT-/ })
    await expect(rows.first()).toBeVisible()
    expect(await rows.count()).toBeGreaterThanOrEqual(2)
    await shot(page, FLOW, 'my-documents')
    const number = (await rows.first().innerText()).match(/CERT-[A-Z0-9-]+/)[0]
    saveRun({ certificateNumber: number })

    const dl = page.waitForEvent('download', { timeout: 30_000 })
    await rows.first().getByRole('button', { name: 'Download' }).click()
    const file = await dl
    expect(file.suggestedFilename()).toMatch(/\.pdf$/)

    // Public verify page: a fresh browser with no session.
    const ctx = await browser.newContext()
    const pub = await ctx.newPage()
    await pub.goto('/verify')
    await pub.getByLabel('Certificate number').fill(number)
    await pub.getByRole('button', { name: 'Verify' }).click()
    await expect(pub.getByText(loadRun().people.emp1.first).first()).toBeVisible()
    await expect(pub.getByText(/genuine document/i).first()).toBeVisible()
    await shot(pub, FLOW, 'public-verify')
    await pub.getByLabel('Certificate number').fill('CERT-DOES-NOT-EXIST')
    await pub.getByRole('button', { name: 'Verify' }).click()
    await expect(pub.getByText(/no match found/i).first()).toBeVisible()
    await ctx.close()
  })
})
