import { todayISO } from './format.js'
/** Monthly amount of a line: fixed, % of basic, or % of fixed earnings. */
export function monthlyOf(line, basic, grossBase) {
  const c = line.component
  if (c?.calculation_type !== 'percentage') return Number(line.amount)
  return ((c.percentage_of === 'gross' ? grossBase : basic) * Number(line.amount)) / 100
}

/** How "set from monthly gross" divides a salary. Same sums as SalaryStructureController::restructure; `special` < 0 = refused. */
export function splitGross(gross, { basic_percent, hra_percent, conveyance }) {
  const basic = Math.round((gross * basic_percent) / 100 / 100) * 100
  const hra = (basic * hra_percent) / 100
  const conv = Math.min(Number(conveyance) || 0, Math.max(0, gross - basic - hra))
  return { basic, hra, conveyance: conv, special: gross - basic - hra - conv }
}

/**
 * Splits salary-structure lines into current (with a computed `monthly`), upcoming and past,
 * and totals the current month. `today` is 'YYYY-MM-DD'.
 */
export function salaryBreakdown(lines = [], today = todayISO()) {
  const isCurrent = (l) => l.effective_from.slice(0, 10) <= today && (!l.effective_to || l.effective_to.slice(0, 10) >= today)
  const cur = lines.filter(isCurrent)
  const upcoming = lines.filter((l) => l.effective_from.slice(0, 10) > today)
  const past = lines.filter((l) => l.effective_to && l.effective_to.slice(0, 10) < today)
  const earnings = cur.filter((l) => l.component?.type === 'earning')
  const basicLine = earnings.find((l) => l.component?.is_basic && l.component?.calculation_type === 'fixed')
    ?? earnings.find((l) => l.component?.calculation_type === 'fixed')
  const basic = basicLine ? Number(basicLine.amount) : 0
  const grossBase = earnings.filter((l) => !(l.component?.calculation_type === 'percentage' && l.component?.percentage_of === 'gross'))
    .reduce((s, l) => s + monthlyOf(l, basic, 0), 0)
  const current = cur.map((l) => ({ ...l, monthly: monthlyOf(l, basic, grossBase) }))
  const gross = current.filter((l) => l.component?.type === 'earning').reduce((s, l) => s + l.monthly, 0)
  const deductions = current.filter((l) => l.component?.type === 'deduction').reduce((s, l) => s + l.monthly, 0)
  return { current, upcoming, past, summary: { gross, deductions, basic, net: gross - deductions } }
}
