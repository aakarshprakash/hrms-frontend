import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { BarChart3, Percent, AlarmClock, UserX, Timer, CalendarX2, FileBarChart2, ArrowUpDown } from 'lucide-react'
import { analyticsApi } from '@/lib/api/analytics'
import { STATUS, GRID, TICK, CURSOR } from '@/lib/chart'
import { WEEKDAYS, dateLabel, days, number } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PageHeader, Card, Input, Table, Tabs, EmptyState, QueryError, ChartTooltip } from '@/components/ui/kit'
import { Metric } from '@/pages/dashboard/KpiStrip'
import { useUrlFilters } from './useUrlFilters'
import { ScopeFilters, KpiRow, Section, Legend, PageSkeleton } from './shared'

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const now = new Date()
const MONTH_START = iso(new Date(now.getFullYear(), now.getMonth(), 1))
const MONTH_END = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0))

const TREND = [
  { key: 'present', label: 'Present', color: STATUS.present },
  { key: 'late', label: 'Late', color: STATUS.late },
  { key: 'half_day', label: 'Half day', color: STATUS.half_day },
  { key: 'absent', label: 'Absent', color: STATUS.absent },
  { key: 'on_leave', label: 'On leave', color: STATUS.on_leave },
]
const pct = (v) => (v === null || v === undefined ? '—' : `${v}%`)

/**
 * Attendance analysis: rates, trends and who needs a conversation, for any
 * period up to a year. Row-level detail lives in Attendance reports.
 */
export default function AttendanceAnalysisPage() {
  const { filters, update, query } = useUrlFilters({ from: MONTH_START, to: MONTH_END, branch_id: '', department_id: '' })
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['analytics-attendance', query],
    queryFn: () => analyticsApi.attendance(query).then((r) => r.data.data),
    placeholderData: keepPreviousData,
  })
  const reportLink = `/attendance/reports?${new URLSearchParams({ ...query, type: 'summary' })}`

  return (
    <div className="space-y-5">
      <PageHeader icon={BarChart3} title="Attendance analysis" subtitle="Attendance rate, lateness, absence and overtime across branches and departments."
        actions={<Link to={reportLink} className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 shadow-sm"><FileBarChart2 size={15} />Detailed reports</Link>} />

      <Card className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-medium text-slate-500">From<Input type="date" className="mt-1" value={filters.from} max={filters.to} onChange={(e) => update({ from: e.target.value })} /></label>
        <label className="text-xs font-medium text-slate-500">To<Input type="date" className="mt-1" value={filters.to} min={filters.from} onChange={(e) => update({ to: e.target.value })} /></label>
        <ScopeFilters filters={filters} update={update} />
      </Card>

      {error && !data ? (
        <Card><QueryError title="Couldn’t load attendance analysis" onRetry={refetch} retrying={isFetching} error={error} /></Card>
      ) : isLoading || !data ? (
        <PageSkeleton />
      ) : (
        <div className={cn('space-y-5 transition-opacity', isFetching && 'opacity-60')}>
          <KpiRow>
            <Metric label="Attendance rate" icon={Percent} value={pct(data.kpis.attendance_rate)} hint={`${number(data.kpis.working_days)} working employee-days; half day counts ½`} />
            <Metric label="Avg late arrival" icon={AlarmClock} value={`${data.kpis.avg_late_minutes}m`} hint={`${pct(data.kpis.late_pct)} of attended days were late`} />
            <Metric label="Absenteeism" icon={UserX} value={pct(data.kpis.absent_pct)} hint="Absent without approved leave" />
            <Metric label="Overtime" icon={Timer} value={`${number(data.kpis.overtime_hours)}h`} hint="Recorded overtime hours" />
            <Metric label="Unplanned leave" icon={CalendarX2} value={days(data.kpis.unplanned_leave_days)} hint="Days of leave applied on or after the leave date" className="col-span-2 lg:col-span-1" />
          </KpiRow>

          <Section title="Daily trend" subtitle={`${dateLabel(data.period.from)} – ${dateLabel(data.period.to)} · employees per day`} action={<Legend items={TREND} />}>
            <TrendChart rows={data.trend} />
          </Section>

          <Section title="When people arrive late" subtitle="Late check-ins by weekday and hour of check-in (local time). Darker cells have more late arrivals.">
            <LateHeatmap cells={data.late_heatmap} />
          </Section>

          <Comparison byBranch={data.by_branch} byDepartment={data.by_department} />

          <div className="grid gap-5 lg:grid-cols-3">
            <TopList title="Frequent late-comers" rows={data.top_late} unit="late" extra={(r) => `avg ${r.avg_late_minutes}m`} />
            <TopList title="Most absent" rows={data.top_absent} unit="absent" />
            <Section title="Loss of pay" subtitle="Days not payable in this period">
              <dl className="divide-y divide-slate-100 text-sm">
                {[['Absent days', data.lop.absent_days], ['Half days (counted ½)', data.lop.half_days], ['Unpaid leave days', data.lop.unpaid_leave_days]].map(([l, v]) => (
                  <div key={l} className="flex justify-between py-2"><dt className="text-slate-600">{l}</dt><dd className="tabular-nums text-slate-900">{days(v)}</dd></div>
                ))}
                <div className="flex justify-between py-2 font-semibold"><dt className="text-slate-900">Total LOP days</dt><dd className="tabular-nums text-slate-900">{days(data.lop.total_days)}</dd></div>
              </dl>
              <p className="mt-2 text-xs text-slate-500">Payroll's final LOP may differ after regularisations and leave approvals.</p>
            </Section>
          </div>
        </div>
      )}
    </div>
  )
}

function TrendChart({ rows }) {
  if (!rows.some((r) => TREND.some((s) => r[s.key] > 0))) {
    return <EmptyState icon={BarChart3} title="No attendance recorded in this period" />
  }
  const data = rows.map((r) => ({ ...r, label: dateLabel(r.date, { day: 'numeric', month: 'short' }) }))
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, left: -12, bottom: 0 }} maxBarSize={28}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} interval="preserveStartEnd" minTickGap={18} />
          <YAxis tickLine={false} axisLine={false} tick={TICK} allowDecimals={false} width={36} />
          <Tooltip content={<ChartTooltip />} cursor={CURSOR} />
          {TREND.map((s, i) => (
            <Bar key={s.key} dataKey={s.key} name={s.label} stackId="day" fill={s.color} isAnimationActive={false} radius={i === TREND.length - 1 ? [3, 3, 0, 0] : 0} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] // Monday first

function LateHeatmap({ cells }) {
  if (!cells.length) return <EmptyState icon={AlarmClock} title="No late arrivals in this period" />
  const hours = cells.map((c) => c.hour)
  const range = Array.from({ length: Math.max(...hours) - Math.min(...hours) + 1 }, (_, i) => Math.min(...hours) + i)
  const at = (w, h) => cells.find((c) => c.weekday === w && c.hour === h)?.count ?? 0
  const max = Math.max(...cells.map((c) => c.count))
  const byDay = (w) => cells.filter((c) => c.weekday === w).reduce((s, c) => s + c.count, 0)
  const byHour = (h) => cells.filter((c) => c.hour === h).reduce((s, c) => s + c.count, 0)
  const hourLabel = (h) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`

  return (
    <div className="overflow-x-auto">
      <table className="text-xs tabular-nums">
        <thead>
          <tr className="text-slate-500">
            <th className="px-2 py-1 text-left font-medium">Day</th>
            {range.map((h) => <th key={h} className="px-1 py-1 font-medium">{hourLabel(h)}</th>)}
            <th className="px-2 py-1 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {WEEK_ORDER.map((w) => (
            <tr key={w}>
              <th className="px-2 py-0.5 text-left font-medium text-slate-600">{WEEKDAYS[w]}</th>
              {range.map((h) => {
                const n = at(w, h)
                return (
                  <td key={h} className="p-0.5">
                    <div title={`${WEEKDAYS[w]} ${hourLabel(h)}: ${n} late`}
                      className="flex h-8 min-w-10 items-center justify-center rounded text-slate-900"
                      style={{ backgroundColor: n ? STATUS.late + Math.round((0.15 + 0.85 * (n / max)) * 255).toString(16).padStart(2, '0') : '#f8fafc' }}>
                      {n || ''}
                    </div>
                  </td>
                )
              })}
              <td className="px-2 text-right font-semibold text-slate-900">{byDay(w)}</td>
            </tr>
          ))}
          <tr>
            <th className="px-2 pt-1 text-left font-medium text-slate-500">Total</th>
            {range.map((h) => <td key={h} className="pt-1 text-center font-semibold text-slate-900">{byHour(h)}</td>)}
            <td />
          </tr>
        </tbody>
      </table>
    </div>
  )
}

const COLUMNS = [
  ['name', 'Name'], ['attendance_rate', 'Attendance %'], ['late_pct', 'Late %'], ['absent_pct', 'Absent %'], ['overtime_hours', 'OT hrs'], ['lop_days', 'LOP days'],
]

function Comparison({ byBranch, byDepartment }) {
  const [tab, setTab] = useState(byBranch.length > 1 ? 'branch' : 'department')
  const [sort, setSort] = useState({ key: 'attendance_rate', dir: 1 })
  const rows = tab === 'branch' ? byBranch : byDepartment
  const sorted = useMemo(() => [...rows].sort((a, b) => {
    const x = a[sort.key] ?? -Infinity
    const y = b[sort.key] ?? -Infinity
    return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir
  }), [rows, sort])

  const columns = COLUMNS.map(([key, label]) => ({
    key,
    align: key === 'name' ? undefined : 'right',
    label: (
      <button type="button" onClick={() => setSort((s) => ({ key, dir: s.key === key ? -s.dir : 1 }))}
        className="inline-flex items-center gap-1 uppercase hover:text-slate-800" aria-label={`Sort by ${label}`}>
        {label}<ArrowUpDown size={12} className={sort.key === key ? 'text-slate-700' : 'text-slate-300'} />
      </button>
    ),
    render: key === 'name' ? (r) => <span className="font-medium text-slate-900">{r.name}</span>
      : key.endsWith('_pct') || key === 'attendance_rate' ? (r) => pct(r[key]) : (r) => days(r[key]),
  }))

  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-4">
        <h2 className="text-base font-semibold text-slate-900">Comparison</h2>
        <Tabs variant="pills" value={tab} onChange={setTab} tabs={[{ key: 'branch', label: 'By branch' }, { key: 'department', label: 'By department' }]} />
      </div>
      <Table className="mt-3" columns={columns} rows={sorted} rowKey="name" empty={<EmptyState title="No attendance recorded" />} />
    </Card>
  )
}

function TopList({ title, rows, unit, extra }) {
  return (
    <Section title={title} subtitle="Top 10 in this period">
      {rows.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">Nobody — good news.</p> : (
        <ol className="divide-y divide-slate-100">
          {rows.map((r, i) => (
            <li key={r.employee_id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-5 text-right text-xs tabular-nums text-slate-400">{i + 1}</span>
              <Link to={`/employees/${r.employee_id}`} className="min-w-0 flex-1 truncate font-medium text-slate-800 hover:text-primary hover:underline">{r.name}</Link>
              <span className="whitespace-nowrap tabular-nums text-slate-600">{r.days} {unit}{extra && <span className="text-slate-400"> · {extra(r)}</span>}</span>
            </li>
          ))}
        </ol>
      )}
    </Section>
  )
}
