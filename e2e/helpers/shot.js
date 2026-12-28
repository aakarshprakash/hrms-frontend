import fs from 'node:fs'
import path from 'node:path'
import { SHOT_ROOT } from './run.js'

let counters = {}

/** Full-page screenshot into docs/qa/screens/<flow>/NN-name.png. */
export async function shot(page, flow, name) {
  const dir = path.join(SHOT_ROOT, flow)
  fs.mkdirSync(dir, { recursive: true })
  counters[flow] = (counters[flow] ?? 0) + 1
  const file = `${String(counters[flow]).padStart(2, '0')}-${name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`
  await page.screenshot({ path: path.join(dir, file), fullPage: true })
  return file
}
