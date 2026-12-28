import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const STATE_DIR = path.resolve(here, '../.state')
// One run file per walkthrough part (QA_PART) so parts can run at the same time; the e2e suite uses run.json.
const runFile = () => process.env.QA_RUN_FILE || path.join(STATE_DIR, process.env.QA_PART ? `run-${process.env.QA_PART}.json` : 'run.json')

export const SHOT_ROOT = path.resolve(here, '../../../docs/qa/screens')
export const PASSWORD = 'QaPass#2026a1' // meets the "letters + numbers" rule; used for every QA login

/** Unique data for one run: stamp, company name, and the QA people. Created once by 01-signup-setup. */
export function newRun() {
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) // e.g. 20261222204500
  const mail = (who) => `qa.${who}+${stamp}@example.test`
  const person = (key, first, last, extra = {}) => ({ key, first, last, name: `${first} ${last}`, email: mail(key), ...extra })
  const run = {
    stamp,
    company: `QA Motors ${stamp}`,
    password: PASSWORD,
    people: {
      admin: person('admin', 'Asha', `Admin${stamp.slice(-4)}`),
      hr: person('hr', 'Hari', `HR${stamp.slice(-4)}`),
      manager: person('manager', 'Meera', `Manager${stamp.slice(-4)}`),
      emp1: person('emp1', 'Eli', `Employee${stamp.slice(-4)}`),
      emp2: person('emp2', 'Exit', `Leaver${stamp.slice(-4)}`),
    },
  }
  fs.mkdirSync(STATE_DIR, { recursive: true })
  fs.writeFileSync(runFile(), JSON.stringify(run, null, 2))
  return run
}

export function loadRun() {
  if (!fs.existsSync(runFile())) throw new Error('No QA run state. Run the full suite (npm run e2e) or 01-signup-setup first.')
  return JSON.parse(fs.readFileSync(runFile(), 'utf8'))
}

/** Merge facts learned during a flow (employee ids, run ids...) so later flows can use them. */
export function saveRun(patch) {
  const run = { ...loadRun(), ...patch }
  fs.writeFileSync(runFile(), JSON.stringify(run, null, 2))
  return run
}

/**
 * Give a QA person a fresh identity (new email / name / code) so a flow that creates them can be re-run
 * against the same company. Called at the start of the step that creates each person.
 */
export function renewPerson(key) {
  const run = loadRun()
  const p = run.people[key]
  const n = Date.now().toString(36).slice(-5)
  const fresh = { ...p, last: p.last.replace(/\d+$/, '') + n, email: `qa.${key}+${run.stamp}${n}@example.test`, code: `Q${key[0].toUpperCase()}${n.toUpperCase()}` }
  fresh.name = `${fresh.first} ${fresh.last}`
  delete fresh.employeeId
  delete fresh.firstPassword
  run.people[key] = fresh
  fs.mkdirSync(STATE_DIR, { recursive: true })
  for (const f of fs.readdirSync(STATE_DIR)) if (f.startsWith(`auth-${run.stamp}-${key}`)) fs.rmSync(path.join(STATE_DIR, f))
  saveRun({ people: run.people })
  return fresh
}
