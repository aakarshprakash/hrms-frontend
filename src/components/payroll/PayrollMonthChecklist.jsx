import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CalendarCheck2, ChevronRight, CircleDashed, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { payrollApi, payrollGroupApi } from '@/lib/api/payroll'
import { branchApi } from '@/lib/api/departments'
import { useRole } from '@/hooks/useRole'
import { money, monthLabel, MONTHS } from '@/lib/format'
import { Card, CardHeader, StatusPill, Tabs, ErrorBanner } from '@/components/ui/kit'
import { Spinner } from '@/components/ui/Spinner'
import ScopeChip from '@/components/payroll/ScopeChip'
import { cn } from '@/lib/utils'

const ORDER = ['draft', 'processing', 'processed', 'finalized', 'paid']

function periods() {
  const now = new Date()
  const cur = { month: now.getMonth() + 1, year: now.getFullYear() }
  const prev = cur.month === 1 ? { month: 12, year: cur.year - 1 } : { month: cur.month - 1, year: cur.year }
  return [prev, cur]
}

/**
 * Where this month's salaries stand, branch by branch and group by group, including anyone who
 * would be left out: a branch with no run, a group not opened, people in no group with no run.
 */
export default function PayrollMonthChecklist({ branchId }) {
  const { can } = useRole()
  const [[prev, cur]] = useState(periods)
  const [which, setWhich] = useState('prev')
  const period = which === 'prev' ? prev : cur

  const { data: runs = [], isLoading, error } = useQuery({
    queryKey: ['payroll-runs', 'month', period.year, period.month, branchId],
    queryFn: () => payrollApi.listRuns({ year: period.year, month: period.month, branch_id: branchId || undefined }).then((r) => r.data?.data ?? []),
  })
  const { data: branches = [] } = useQuery({ queryKey: ['branches'], queryFn: () => branchApi.list().then((r) => r.data?.data ?? []) })
  const { data: groupsData } = useQuery({
    queryKey: ['payroll-groups', 'checklist', branchId],
    queryFn: () => payrollGroupApi.list({ branch_id: branchId || undefined }).then((r) => r.data),
    enabled: can('payroll.view') || can('payroll.manage'),
  })

  const rows = useMemo(() => {
    const groups = groupsData?.data ?? []
    const ungrouped = groupsData?.ungrouped ?? {}
    const list = branchId ? branches.filter((b) => String(b.id) === String(branchId)) : branches
    return list.map((b) => {
      const mine = runs.filter((r) => r.branch_id === b.id)
      const missing = []
      if (mine.length === 0) {
        missing.push('No payroll opened')
      } else if (!mine.some((r) => r.scope === 'all')) {
        // Paying by group: every active group and the people in none need a run.
        for (const g of groups.filter((x) => x.branch_id === b.id && x.employees_count > 0)) {
          if (!mine.some((r) => r.payroll_group_id === g.id)) missing.push(`${g.name}: not opened`)
        }
        const loose = Number(ungrouped[b.id] ?? 0)
        if (loose > 0 && !mine.some((r) => r.scope === 'ungrouped')) missing.push(`${loose} not in any group: not opened`)
      }
      const least = mine.reduce((lo, r) => Math.min(lo, ORDER.indexOf(r.status)), ORDER.length)
      return { branch: b, runs: mine, missing, done: missing.length === 0 && mine.length > 0 && least === ORDER.indexOf('paid') }
    })
  }, [branches, runs, groupsData, branchId])

  const done = rows.filter((r) => r.done).length

  return (
    <Card padded={false}>
      <CardHeader icon={CalendarCheck2} title={`${monthLabel(period.month, period.year)} payroll`}
        subtitle={rows.length ? `${done} of ${rows.length} branch${rows.length === 1 ? '' : 'es'} fully paid` : 'Where salaries stand'}
        actions={<Tabs variant="pills" value={which} onChange={setWhich} tabs={[
          { key: 'prev', label: MONTHS[prev.month - 1].slice(0, 3) },
          { key: 'cur', label: MONTHS[cur.month - 1].slice(0, 3) },
        ]} />} />
      {isLoading ? <div className="flex justify-center py-8"><Spinner className="h-6 w-6" /></div> : error ? <ErrorBanner error={error} className="m-4" /> : (
        <ul className="divide-y divide-slate-100">
          {rows.map(({ branch, runs: mine, missing, done: complete }) => (
            <li key={branch.id} className="px-5 py-3">
              <div className="flex items-center gap-2">
                {complete ? <CheckCircle2 size={16} className="text-emerald-500" /> : missing.length ? <CircleDashed size={16} className="text-amber-500" /> : <CircleDashed size={16} className="text-blue-500" />}
                <p className="flex-1 text-sm font-semibold text-slate-800">{branch.name}</p>
                {missing.length > 0 && can('payroll.manage') && (
                  <Link to="/payroll/runs" className="text-xs font-medium text-blue-700 hover:underline">Open payroll</Link>
                )}
              </div>
              {mine.length > 0 && (
                <div className="mt-1.5 space-y-1 pl-6">
                  {mine.map((r) => (
                    <Link key={r.id} to={`/payroll/runs/${r.id}`} className="group flex items-center gap-2 rounded-md py-0.5 text-xs hover:text-blue-700">
                      <ScopeChip run={r} showAll />
                      <span className="flex-1 truncate text-slate-500">{r.payslips_count ? `${r.payslips_count} payslips` : ''}{r.totals?.net ? ` · ${money(r.totals.net)}` : ''}</span>
                      <StatusPill status={r.is_stuck ? 'failed' : r.status} label={r.is_stuck ? 'Stopped' : undefined} />
                      <ChevronRight size={14} className="text-slate-300 group-hover:text-blue-500" />
                    </Link>
                  ))}
                </div>
              )}
              {missing.map((m) => (
                <p key={m} className={cn('mt-1 flex items-center gap-1.5 pl-6 text-xs text-amber-700')}><AlertTriangle size={12} /> {m}</p>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
