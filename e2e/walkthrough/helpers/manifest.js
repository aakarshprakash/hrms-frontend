import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Walkthrough recorder: each step() saves a screenshot and appends a row to docs/qa/walkthrough/<part>/steps.json,
// which e2e/walkthrough/build-pdf.mjs turns into the PDF. Bugs go in docs/qa/walkthrough/<part>/bugs.json.
const here = path.dirname(fileURLToPath(import.meta.url))
export const WALK_ROOT = path.resolve(here, '../../../../docs/qa/walkthrough')

const partDir = (part) => path.join(WALK_ROOT, part)
const stepsFile = (part) => path.join(partDir(part), 'steps.json')
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)

/** Start a part from scratch: removes its old screenshots and steps (bugs.json is kept). */
export function resetPart(part) {
  fs.rmSync(path.join(partDir(part), 'img'), { recursive: true, force: true })
  fs.rmSync(stepsFile(part), { force: true })
}

/**
 * Record one step: a screenshot plus its caption.
 * what = what the user does; result = what happened (include key numbers);
 * status = 'ok' | 'bug-fixed' | 'bug-open' (note says which bug).
 */
export async function step(page, part, { section, title, role = '', what, result = '', status = 'ok', note = '', fullPage = false }) {
  if (!section || !title || !what) throw new Error('step() needs section, title and what')
  const file = stepsFile(part)
  const steps = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []
  const n = steps.length + 1
  const img = `img/${String(n).padStart(3, '0')}-${slug(title)}.jpg`
  fs.mkdirSync(path.join(partDir(part), 'img'), { recursive: true })
  await page.screenshot({ path: path.join(partDir(part), img), fullPage, type: 'jpeg', quality: 80 })
  const width = page.viewportSize()?.width ?? 1440
  steps.push({ n, section, title, role, url: new URL(page.url()).pathname, img, viewport: width < 800 ? 'phone' : 'desktop', what, result, status, note })
  fs.writeFileSync(file, JSON.stringify(steps, null, 2))
}
