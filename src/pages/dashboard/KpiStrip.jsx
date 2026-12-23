import { Link } from 'react-router-dom'
import { Users, UserCheck, Palmtree, Inbox, UserPlus, IndianRupee, Clock } from 'lucide-react'
import { moneyShort } from '@/lib/format'
import { cn } from '@/lib/utils'

export function Metric({ label, icon: Icon, value, hint, to, alert, className, children }) {
  const body = (
    <>
      <p className="flex items-center gap-1.5 text-sm text-slate-500">
        <Icon size={15} className="shrink-0 text-slate-400" />{label}
      </p>
      <p className="mt-2 flex items-center gap-2 font-display text-[28px] font-semibold leading-none tabular-nums text-slate-900">
        {value}
        {alert && <span role="img" aria-label="needs attention" className="h-2 w-2 rounded-full bg-amber-500" />}
      </p>
      {hint && <p className="mt-2 text-xs leading-snug text-slate-500">{hint}</p>}
      {children}
    </>
  )
  const base = cn('block bg-white px-5 py-4', className)
  if (!to) return <div className={base}>{body}</div>
  return (
    <Link to={to} className={cn(base, 'outline-none transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-blue')}>
      {body}
    </Link>
  )
}

/** The figures HR checks first, as one connected strip rather than separate tiles. */
export default function KpiStrip({ data, can }) {
  const { headcount, today, approvals, payroll } = data
  const checkedIn = today.on_time + today.late
  const latest = payroll?.latest
  const previous = payroll?.previous
  const costDelta = latest && previous?.cost > 0 ? ((latest.cost - previous.cost) / previous.cost) * 100 : null
  const headcountHint = headcount.joiners > 0 ? `+${headcount.joiners} joined this month`
    : headcount.exits > 0 ? `${headcount.exits} leaving this month` : 'No change this month'

  return (
    <section aria-label="Key figures" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-slate-200/80 shadow-xs ring-1 ring-slate-200/80 lg:grid-cols-5">
      <Metric label="Active employees" icon={Users} value={headcount.active} hint={headcountHint} to={can('employees.view') ? '/employees' : undefined} />

      <Metric label="Present today" icon={UserCheck} value={today.rate === null ? '—' : `${Math.round(today.rate)}%`}
        hint={`${checkedIn} of ${today.scheduled} scheduled${today.late ? `, ${today.late} late` : ''}`} to={can('attendance.view') ? '/attendance/manage' : undefined}>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-brand-teal" style={{ width: `${today.rate ?? 0}%` }} />
        </div>
      </Metric>

      <Metric label="On leave today" icon={Palmtree} value={today.on_leave} hint={`${today.off} on weekly off or holiday`} to="/leaves" />

      {approvals ? (
        <Metric label="Waiting for you" icon={Inbox} value={approvals.total} alert={approvals.total > 0}
          hint={`${approvals.all_pending} pending across your teams`} to="/approvals" />
      ) : (
        <Metric label="Joined this month" icon={UserPlus} value={headcount.joiners} hint="New employees" />
      )}

      {latest ? (
        <Metric label={`Payroll cost, ${latest.label}`} icon={IndianRupee} value={moneyShort(latest.cost)} to="/payroll" className="col-span-2 lg:col-span-1"
          hint={costDelta !== null ? `${Math.abs(costDelta).toFixed(1)}% ${costDelta >= 0 ? 'more' : 'less'} than ${previous.label}` : `${latest.employees} employees`} />
      ) : (
        <Metric label="Late arrivals" icon={Clock} value={today.late} hint="Today, after the grace period" className="col-span-2 lg:col-span-1" />
      )}
    </section>
  )
}
