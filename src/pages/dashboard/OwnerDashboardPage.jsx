import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts'
import { Briefcase, Users, UserCheck, CalendarCheck, IndianRupee, Inbox } from 'lucide-react'
import { ownerDashboardApi } from '@/lib/api/departments'
import { useAuthStore } from '@/store/authStore'
import { PageHeader, Card, CardHeader, StatCard, Input, ErrorBanner, Skeleton, ChartTooltip } from '@/components/ui/kit'
import { money, moneyShort, number, MONTHS_SHORT } from '@/lib/format'
import { GRID, TICK, SERIES } from '@/lib/chart'
import { cn } from '@/lib/utils'

const thisMonth = () => new Date().toISOString().slice(0, 7)
const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`)
const monthTick = (ym) => MONTHS_SHORT[Number(ym.slice(5, 7)) - 1] + ' ' + ym.slice(2, 4)

// Only say "nothing waiting" when the count is zero.
const pendingHint = ({ total, oldest_days: days }) => {
  if (!total) return 'Nothing waiting'
  if (!days) return 'Oldest raised today'
  return `Oldest waiting ${days} day${days === 1 ? '' : 's'}`
}

const COLUMNS = [
  ['Headcount', (r) => number(r.headcount.active)],
  ['Present today', (r) => number(r.today.present)],
  ['Absent today', (r) => number(r.today.absent)],
  ['Attendance % (month)', (r) => pct(r.month.attendance_pct)],
  ['LOP days', (r) => number(r.month.lop_days)],
  ['Gross salary', (r) => money(r.salary.gross)],
  ['Pending approvals', (r) => number(r.pending.total)],
]

function Kpis({ totals }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
      <StatCard label="Active headcount" icon={Users} value={number(totals.headcount.active)}
        hint={`${totals.headcount.joiners} joined · ${totals.headcount.exits} left this month`} />
      <StatCard label="Present today" icon={UserCheck} value={number(totals.today.present)}
        hint={`${totals.today.absent} absent · ${totals.today.on_leave} on leave · ${totals.today.not_punched} not punched`} />
      <StatCard label="Attendance this month" icon={CalendarCheck} value={pct(totals.month.attendance_pct)}
        hint={`${number(totals.month.lop_days)} LOP days · ${totals.month.single_punch_days} single punches`} />
      <StatCard label="Gross salary" icon={IndianRupee} value={moneyShort(totals.salary.gross)}
        hint={`Net ${moneyShort(totals.salary.net)} · employer PF ${moneyShort(totals.salary.employer_pf)}`} />
      <StatCard label="Pending approvals" icon={Inbox} value={number(totals.pending.total)}
        hint={pendingHint(totals.pending)} />
    </div>
  )
}

function ComparisonTable({ businesses, activeBranchId, onPickBranch }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200/80 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
            <th className="px-4 py-2.5">Branch</th>
            {COLUMNS.map(([label]) => <th key={label} className="whitespace-nowrap px-4 py-2.5 text-right">{label}</th>)}
          </tr>
        </thead>
        {businesses.map((biz) => (
          <tbody key={biz.id ?? 'none'} className="divide-y divide-slate-100 border-b border-slate-200">
            <tr className="bg-slate-50/60 font-semibold text-slate-900">
              <td className="px-4 py-2.5">{biz.name}</td>
              {COLUMNS.map(([label, value]) => <td key={label} className="px-4 py-2.5 text-right tabular-nums">{value(biz.totals)}</td>)}
            </tr>
            {biz.branches.map((b) => (
              <tr key={b.id} tabIndex={0} onClick={() => onPickBranch(b.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPickBranch(b.id) } }}
                title="Work in this branch"
                className={cn('cursor-pointer transition-colors hover:bg-slate-50 focus-visible:bg-primary-soft focus-visible:outline-none',
                  activeBranchId === b.id && 'bg-primary-soft')}>
                <td className="px-4 py-2.5 pl-8 text-slate-700">{b.name}</td>
                {COLUMNS.map(([label, value]) => <td key={label} className="px-4 py-2.5 text-right tabular-nums text-slate-700">{value(b)}</td>)}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
    </div>
  )
}

function SalaryTrend({ businesses }) {
  const months = businesses[0]?.trend.map((t) => t.month) ?? []
  const rows = months.map((m, i) => ({ month: m, ...Object.fromEntries(businesses.map((b) => [b.name, b.trend[i]?.gross ?? 0])) }))
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 8, right: 16, left: -4, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="month" tickLine={false} axisLine={false} tick={TICK} tickFormatter={monthTick} />
          <YAxis tickLine={false} axisLine={false} tick={TICK} tickFormatter={(v) => moneyShort(v).replace('₹', '')} width={48} />
          <Tooltip content={<ChartTooltip format={money} labelFormat={monthTick} />} />
          {businesses.length > 1 && <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />}
          {businesses.map((b, i) => (
            <Line key={b.id ?? 'none'} type="monotone" dataKey={b.name} name={b.name} stroke={SERIES[i % SERIES.length]} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Company Owner: every business and branch side by side. Follows the header's business selection. */
export default function OwnerDashboardPage() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId)
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const setActiveBranch = useAuthStore((s) => s.setActiveBranch)
  const [month, setMonth] = useState(thisMonth)

  const { data, isLoading, error } = useQuery({
    queryKey: ['owner-dashboard', activeBusinessId, month],
    queryFn: () => ownerDashboardApi.get({ month, business_id: activeBusinessId || undefined }).then((r) => r.data.data),
  })

  return (
    <div className="space-y-6">
      <PageHeader icon={Briefcase} title="Owner dashboard" subtitle="Headcount, attendance, salary cost and approvals across your businesses and branches."
        actions={<Input type="month" value={month} max={thisMonth()} onChange={(e) => setMonth(e.target.value || thisMonth())} aria-label="Month" className="w-40" />} />
      <ErrorBanner error={error} />

      {isLoading || !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-28" />)}</div>
      ) : (
        <>
          <Kpis totals={data.totals} />
          <Card padded={false}>
            <CardHeader title="Branches compared" subtitle="Today's attendance is live; the rest is for the selected month. Click a branch to work in it." className="p-4" />
            <ComparisonTable businesses={data.businesses} activeBranchId={activeBranchId} onPickBranch={setActiveBranch} />
          </Card>
          <Card>
            <CardHeader title="Gross salary, last 6 months" subtitle="Processed and finalized payroll, per business." />
            <SalaryTrend businesses={data.businesses} />
          </Card>
        </>
      )}
    </div>
  )
}
