import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { Users, UserPlus, UserMinus, TrendingDown, Hourglass, PieChart } from 'lucide-react'
import { analyticsApi } from '@/lib/api/analytics'
import { SERIES, GRID, TICK, CURSOR } from '@/lib/chart'
import { MONTHS_SHORT, dateLabel, number } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PageHeader, Card, Input, Tabs, EmptyState, QueryError, ChartTooltip } from '@/components/ui/kit'
import { Metric } from '@/pages/dashboard/KpiStrip'
import { useUrlFilters } from './useUrlFilters'
import { ScopeFilters, KpiRow, Section, Legend, PageSkeleton } from './shared'

const now = new Date()
const TODAY = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`

const MOVEMENT = [{ key: 'joiners', label: 'Joiners', color: SERIES[0] }, { key: 'exits', label: 'Exits', color: SERIES[1] }]
const DIMENSIONS = [
  ['department', 'Department'], ['designation', 'Designation'], ['branch', 'Branch'], ['gender', 'Gender'],
  ['employment_type', 'Employment type'], ['age', 'Age'], ['tenure', 'Tenure'],
]
const titleCase = (s) => String(s).replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
const monthLabel = (ym) => { const [y, m] = ym.split('-'); return `${MONTHS_SHORT[Number(m) - 1]} ${y.slice(2)}` }

/** Workforce analysis: headcount, movement, composition and what's coming up. */
export default function EmployeeAnalysisPage() {
  const { filters, update, query } = useUrlFilters({ as_of: TODAY, branch_id: '', department_id: '' })
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['analytics-employees', query],
    queryFn: () => analyticsApi.employees(query).then((r) => r.data.data),
    placeholderData: keepPreviousData,
  })

  return (
    <div className="space-y-5">
      <PageHeader icon={PieChart} title="Employee analysis" subtitle="Headcount, joiners and exits, attrition and workforce composition." />

      <Card className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-medium text-slate-500">As of<Input type="date" className="mt-1" value={filters.as_of} onChange={(e) => update({ as_of: e.target.value })} /></label>
        <ScopeFilters filters={filters} update={update} />
      </Card>

      {error && !data ? (
        <Card><QueryError title="Couldn’t load employee analysis" onRetry={refetch} retrying={isFetching} error={error} /></Card>
      ) : isLoading || !data ? (
        <PageSkeleton />
      ) : (
        <div className={cn('space-y-5 transition-opacity', isFetching && 'opacity-60')}>
          <KpiRow>
            <Metric label="Active headcount" icon={Users} value={number(data.kpis.headcount)} hint={`On ${dateLabel(data.as_of)}`} />
            <Metric label="Joiners" icon={UserPlus} value={number(data.kpis.joiners)} hint={`Last 12 months · ${data.kpis.joiners_this_month} this month`} />
            <Metric label="Exits" icon={UserMinus} value={number(data.kpis.exits)} hint={`Last 12 months · ${data.kpis.exits_this_month} this month`} />
            <Metric label="Attrition (annual)" icon={TrendingDown} value={data.kpis.attrition_rate === null ? '—' : `${data.kpis.attrition_rate}%`}
              hint="Exits in the last 12 months ÷ average month-end headcount × 100" />
            <Metric label="Average tenure" icon={Hourglass} value={data.kpis.avg_tenure_years === null ? '—' : `${data.kpis.avg_tenure_years} yrs`}
              hint="Since date of joining, active employees" className="col-span-2 lg:col-span-1" />
          </KpiRow>

          <div className="grid gap-5 lg:grid-cols-2">
            <Section title="Headcount" subtitle="At each month end, last 12 months">
              <MonthChart rows={data.trend} series={[{ key: 'headcount', label: 'Headcount', color: SERIES[0] }]} />
            </Section>
            <Section title="Joiners and exits" subtitle="Per month, last 12 months" action={<Legend items={MOVEMENT} />}>
              <MonthChart rows={data.trend} series={MOVEMENT} />
            </Section>
          </div>

          <Breakdowns breakdowns={data.breakdowns} total={data.kpis.headcount} />

          <div className="grid gap-5 lg:grid-cols-3">
            <Upcoming title="Probation ending" rows={data.upcoming.probation} />
            <Upcoming title="Work anniversaries" rows={data.upcoming.anniversaries} extra={(r) => `${r.years} yr${r.years === 1 ? '' : 's'}`} />
            <Upcoming title="Birthdays" rows={data.upcoming.birthdays} />
          </div>
        </div>
      )}
    </div>
  )
}

function MonthChart({ rows, series }) {
  const data = rows.map((r) => ({ ...r, label: monthLabel(r.month) }))
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }} barGap={3} maxBarSize={22}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} interval="preserveStartEnd" minTickGap={12} />
          <YAxis tickLine={false} axisLine={false} tick={TICK} allowDecimals={false} width={36} />
          <Tooltip content={<ChartTooltip format={number} />} cursor={CURSOR} />
          {series.map((s) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[3, 3, 0, 0]} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** One dimension at a time, as labelled bars (readable on a phone, no pie charts). */
function Breakdowns({ breakdowns, total }) {
  const [dim, setDim] = useState('department')
  const rows = breakdowns[dim] ?? []
  const max = Math.max(1, ...rows.map((r) => r.count))
  const label = (r) => (['gender', 'employment_type'].includes(dim) ? titleCase(r.label) : r.label)

  return (
    <Card>
      <div className="mb-3 flex flex-col gap-3">
        <h2 className="text-base font-semibold text-slate-900">Workforce composition</h2>
        <Tabs variant="pills" value={dim} onChange={setDim} tabs={DIMENSIONS.map(([key, l]) => ({ key, label: l }))} />
      </div>
      {rows.length === 0 ? <EmptyState icon={Users} title="No active employees" /> : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.key ?? 'none'} className="grid grid-cols-[minmax(0,10rem)_1fr_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,14rem)_1fr_auto]">
              <span className="truncate text-slate-700" title={label(r)}>{label(r)}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <span className="block h-full rounded-full" style={{ width: `${(r.count / max) * 100}%`, backgroundColor: SERIES[0] }} />
              </span>
              <span className="whitespace-nowrap text-right tabular-nums text-slate-900">{number(r.count)} <span className="text-xs text-slate-400">{total ? Math.round((r.count / total) * 100) : 0}%</span></span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Upcoming({ title, rows, extra }) {
  return (
    <Section title={title} subtitle="Next 30 days">
      {rows.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">None coming up.</p> : (
        <ul className="divide-y divide-slate-100">
          {rows.map((r) => (
            <li key={r.employee_id} className="flex items-center gap-3 py-2 text-sm">
              <Link to={`/employees/${r.employee_id}`} className="min-w-0 flex-1 truncate font-medium text-slate-800 hover:text-primary hover:underline">{r.name}</Link>
              <span className="whitespace-nowrap tabular-nums text-slate-600">
                {dateLabel(r.on_date, { day: 'numeric', month: 'short' })}{extra && <span className="text-slate-400"> · {extra(r)}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}
