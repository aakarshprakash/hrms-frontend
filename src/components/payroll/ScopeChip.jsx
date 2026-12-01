import { Layers, Users } from 'lucide-react'
import { cn } from '@/lib/utils'
import { groupColor, GROUP_COLORS } from '@/lib/payrollGroups'

/** Who a payroll run pays: a group chip, "Not in any group", or nothing for an all-employees run (unless `showAll`). */
export default function ScopeChip({ run, showAll = false, className }) {
  if (!run) return null
  if ((run.scope ?? 'all') === 'all') {
    if (!showAll) return null
    return (
      <span className={cn('inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[12px] font-medium text-slate-600 ring-1 ring-inset ring-slate-500/20', className)}>
        <Users size={12} /> All employees
      </span>
    )
  }
  const c = run.scope === 'group' ? groupColor(run.group?.color) : GROUP_COLORS.slate
  return (
    <span className={cn('inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset', c.chip, className)}>
      <Layers size={12} /> {run.scope_label ?? run.group?.name ?? 'Not in any group'}
    </span>
  )
}
