import { loadRun } from './run.js'
// Dates relative to "today" so the suite works on any day. Head Office weekly off is Tuesday (automotive template).
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => iso(new Date())
export const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return iso(d) }
export const daysAhead = (n) => daysAgo(-n)
const qaHolidays = () => { try { return loadRun().holidays ?? [] } catch { return [] } }
const isWorkingDay = (d) => d.getDay() !== 2 && !qaHolidays().includes(iso(d)) // not Tuesday, not a QA holiday

/** The first working day on or after the Nth of the previous month, e.g. for payroll LOP / leave checks. */
export function prevMonthDay(n = 11) {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth() - 1, n)
  while (!isWorkingDay(d)) d.setDate(d.getDate() + 1)
  return iso(d)
}
export const prevMonth = () => { const d = new Date(); d.setMonth(d.getMonth() - 1, 1); return { month: d.getMonth() + 1, year: d.getFullYear(), name: d.toLocaleString('en-US', { month: 'long' }) } }

/**
 * The Nth working day after today (N=1 is the next one): different N never give the same day.
 * Stays inside the current leave year (calendar year): near 31 Dec it counts back from yesterday instead,
 * because leave for next year isn't credited until 1 Jan.
 */
export function nextWorkingDay(n = 1) {
  const d = new Date()
  const year = d.getFullYear()
  let left = n
  while (left > 0) {
    d.setDate(d.getDate() + 1)
    if (d.getFullYear() !== year) break
    if (isWorkingDay(d)) left--
  }
  if (left === 0) return iso(d)
  const back = new Date()
  while (left > 0) { back.setDate(back.getDate() - 1); if (isWorkingDay(back)) left-- }
  return iso(back)
}
