import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { BarChart3, UserPlus, CheckCircle2, ChevronRight } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts'
import api from '@/lib/api/axios'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { moneyShort, money, dateLabel } from '@/lib/format'
import { cn } from '@/lib/utils'
import { foldOther, GRID, TICK, CURSOR, SERIES, STATUS } from '@/lib/chart'
import { Card, Button, Avatar, ChartTooltip, QueryError } from '@/components/ui/kit'
import RollCall from './RollCall'
import KpiStrip from './KpiStrip'

const TREND_SERIES = [
  { key: 'onTime', label: 'On time', color: STATUS.present },
  { key: 'late', label: 'Late', color: STATUS.late },
  { key: 'absent', label: 'Absent', color: STATUS.absent },
]
const APPROVAL_ROWS = [['leave', 'leave request'], ['regularization', 'punch correction'], ['overtime', 'overtime claim'], ['salary_advance', 'salary advance'], ['incentive', 'incentive'], ['exit', 'exit settlement']]
const OUT_LIMIT = 5

const toDate = (iso) => new Date(iso + 'T00:00:00')
const shortDay = (iso) => dateLabel(toDate(iso), { day: 'numeric', month: 'short' })
const weekday = (iso) => dateLabel(toDate(iso), { weekday: 'short' })
const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

/** The organisation dashboard: today first, then the fortnight, then the workforce. */
export default function OrgDashboard() {
  const user = useAuthStore((s) => s.user)
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const branches = useAuthStore((s) => s.branches)
  const { can } = useRole()
  const branch = branches.find((b) => b.id === activeBranchId)

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['dashboard-overview', activeBranchId],
    queryFn: () => api.get('/dashboard/overview', { params: { branch_id: activeBranchId ?? '' } }).then((r) => r.data.data),
    refetchInterval: 120_000,
  })

  const today = dateLabel(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
            {today}
            {branch && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{branch.name}</span>}
          </p>
          <h1 className="mt-1 font-display text-[26px] font-semibold tracking-tight text-slate-900">{greeting()}, {user?.name?.split(' ')[0] ?? 'there'}</h1>
        </div>
        <div className="flex gap-2">
          {can('attendance.view') && <Link to="/attendance/reports"><Button variant="secondary" icon={BarChart3}>Reports</Button></Link>}
          {can('employees.manage') && <Link to="/employees/new"><Button icon={UserPlus}>Add employee</Button></Link>}
        </div>
      </header>

      {error && !data ? (
        <Card><QueryError title="Couldn’t load the dashboard" onRetry={refetch} retrying={isFetching} error={error} /></Card>
      ) : isLoading || !data ? <DashboardSkeleton /> : (
        <>
          <KpiStrip data={data} can={can} />
          <div className="grid gap-6 lg:grid-cols-3">
            <RollCall today={data.today} />
            <NeedsYou approvals={data.approvals} />
          </div>
          <div className="grid gap-6 lg:grid-cols-3">
            <TrendPanel trend={data.trend} />
            <PeoplePanel out={data.out_today} holidays={data.holidays} celebrations={data.celebrations} />
          </div>
          <Workforce data={data} canViewPeople={can('employees.view')} />
        </>
      )}
    </div>
  )
}

function Panel({ title, action, className, children }) {
  return (
    <Card padded={false} className={cn('flex flex-col', className)}>
      <div className="flex items-baseline justify-between gap-3 px-5 pb-1 pt-4">
        <h2 className="font-display text-base font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  )
}

function PanelLink({ to, children }) {
  return <Link to={to} className="shrink-0 text-sm font-medium text-brand-blue hover:underline">{children}</Link>
}

function NeedsYou({ approvals }) {
  const tasks = approvals ? APPROVAL_ROWS.filter(([key]) => approvals[key] > 0).map(([key, noun]) => ({ key, count: approvals[key], noun })) : []
  const elsewhere = approvals ? approvals.all_pending - approvals.total : 0

  return (
    <Panel title="Needs you" action={approvals && <PanelLink to="/approvals">Inbox</PanelLink>}>
      {tasks.length === 0 ? (
        <div className="flex flex-1 items-center gap-3 px-5 py-6">
          <CheckCircle2 size={20} className="shrink-0 text-brand-teal" />
          <p className="text-sm text-slate-600">You’re all caught up. New requests will show up here.</p>
        </div>
      ) : (
        <ul className="flex-1 px-2 pb-2 pt-1">
          {tasks.map((t) => (
            <li key={t.key}>
              <Link to={`/approvals?tab=${t.key}`} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-slate-50">
                <span className="w-8 font-display text-xl font-semibold tabular-nums text-slate-900">{t.count}</span>
                <span className="flex-1 text-sm text-slate-600">{t.count === 1 ? t.noun : `${t.noun}s`} to review</span>
                <ChevronRight size={16} className="text-slate-300" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {elsewhere > 0 && <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">{elsewhere} more waiting on other approvers in your teams.</p>}
    </Panel>
  )
}

function TrendPanel({ trend }) {
  // The API's `present` already includes late arrivals; split them so the bars stack cleanly.
  const rows = trend.map((t) => ({ label: shortDay(t.date), onTime: Math.max(t.present - t.late, 0), late: t.late, absent: t.absent }))
  const rates = trend.map((t) => t.rate).filter((r) => r !== null)
  const avg = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null
  const empty = rows.every((r) => r.onTime + r.late + r.absent === 0)

  return (
    <Panel title="Last 14 days" className="lg:col-span-2"
      action={!empty && (
        <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 text-xs text-slate-500">
          {TREND_SERIES.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: s.color }} />{s.label}</span>)}
        </div>
      )}>
      {empty ? (
        <p className="px-5 pb-5 text-sm text-slate-500">No attendance recorded in the last two weeks. Daily bars appear once people start punching in.</p>
      ) : (
        <>
          {avg !== null && <p className="px-5 text-sm text-slate-500">On average {Math.round(avg)}% of scheduled staff were present.</p>}
          <div className="min-h-[220px] flex-1 px-2 pb-3 pt-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 4, right: 16, left: -12, bottom: 0 }} maxBarSize={28}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} interval="preserveStartEnd" minTickGap={18} />
                <YAxis tickLine={false} axisLine={false} tick={TICK} allowDecimals={false} width={36} />
                <Tooltip content={<ChartTooltip />} cursor={CURSOR} />
                {TREND_SERIES.map((s, i) => (
                  <Bar key={s.key} dataKey={s.key} name={s.label} stackId="day" fill={s.color} isAnimationActive={false}
                    radius={i === TREND_SERIES.length - 1 ? [3, 3, 0, 0] : 0} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Panel>
  )
}

/** Holidays and celebrations grouped by date, so six anniversaries on one day read as one line. */
function upcomingGroups(holidays, celebrations) {
  const byDate = new Map()
  const bucket = (date) => {
    if (!byDate.has(date)) byDate.set(date, { date, holidays: [], birthday: [], anniversary: [] })
    return byDate.get(date)
  }
  holidays.forEach((h) => bucket(h.date).holidays.push(h))
  celebrations.forEach((c) => bucket(c.date)[c.kind]?.push(c))
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).map((g) => ({
    date: g.date,
    items: [
      ...g.holidays.map((h) => ({ key: `h-${h.name}`, text: h.name, sub: 'holiday' })),
      ...celebrationItem(g.birthday, ['birthday', 'birthdays'], (c) => `${c.name}’s birthday`),
      ...celebrationItem(g.anniversary, ['work anniversary', 'work anniversaries'], (c) => `${c.name}, ${plural(c.years, 'year')} at work`),
    ],
  }))
}

function celebrationItem(list, [one, many], single) {
  if (list.length === 0) return []
  if (list.length === 1) return [{ key: `${one}-${list[0].name}`, text: single(list[0]) }]
  return [{ key: one, text: plural(list.length, one, many), names: list.map((c) => c.name) }]
}

function AvatarStack({ names }) {
  const shown = names.slice(0, 4)
  return (
    <span className="flex items-center gap-1" title={names.join(', ')}>
      {shown.map((n, i) => <Avatar key={n + i} name={n} size="xs" />)}
      {names.length > shown.length && <span className="ml-0.5 text-xs text-slate-500">+{names.length - shown.length}</span>}
    </span>
  )
}

function PeoplePanel({ out, holidays, celebrations }) {
  const groups = upcomingGroups(holidays, celebrations).slice(0, 4)
  return (
    <Panel title="Out today" action={<PanelLink to="/leaves">Leave calendar</PanelLink>}>
      {out.length === 0 ? <p className="px-5 pb-4 text-sm text-slate-500">No one is on leave today.</p> : (
        <ul className="space-y-2.5 px-5 pb-4 pt-1">
          {out.slice(0, OUT_LIMIT).map((p) => (
            <li key={p.id} className="flex items-center gap-3">
              <Avatar name={p.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{p.name}</p>
                <p className="truncate text-xs text-slate-500">{p.type}{p.half_day_session ? ', half day' : ''}</p>
              </div>
              <span className="shrink-0 text-xs text-slate-500">Back {weekday(p.back_on)}</span>
            </li>
          ))}
          {out.length > OUT_LIMIT && <li><PanelLink to="/leaves">{out.length - OUT_LIMIT} more on leave</PanelLink></li>}
        </ul>
      )}

      <div className="mt-auto border-t border-slate-100 px-5 pb-5 pt-4">
        <h3 className="font-display text-sm font-semibold text-slate-900">Coming up</h3>
        {groups.length === 0 ? <p className="mt-1.5 text-sm text-slate-500">No holidays or celebrations in the next two weeks.</p> : (
          <ul className="mt-3 space-y-3">
            {groups.map((g) => {
              const d = toDate(g.date)
              return (
                <li key={g.date} className="flex gap-3">
                  <div className="w-11 shrink-0 rounded-lg bg-slate-50 py-1 text-center ring-1 ring-slate-200/70">
                    <p className="font-display text-base font-semibold leading-tight text-slate-900">{d.getDate()}</p>
                    <p className="text-2xs text-slate-500">{dateLabel(d, { month: 'short' })}</p>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                    {g.items.map((it) => (
                      <div key={it.key} className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <p className="text-sm text-slate-700">{it.text}{it.sub && <span className="text-slate-500"> ({it.sub})</span>}</p>
                        {it.names && <AvatarStack names={it.names} />}
                      </div>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Panel>
  )
}

function Workforce({ data, canViewPeople }) {
  const { headcount, by_department: departments, by_branch: branchRows, payroll, recent_joiners: joiners } = data
  const panels = [
    <HeadcountPanel key="headcount" headcount={headcount} departments={departments} canViewPeople={canViewPeople} />,
    payroll?.months?.length > 0 && <PayrollPanel key="payroll" payroll={payroll} />,
    branchRows.length > 1 && <BranchesPanel key="branches" branches={branchRows} total={headcount.active} />,
    joiners.length > 0 && <JoinersPanel key="joiners" joiners={joiners} />,
  ].filter(Boolean)
  const cols = { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-2 2xl:grid-cols-4' }[panels.length]
  return <section aria-label="Workforce" className={cn('grid items-start gap-6', cols)}>{panels}</section>
}

function ShareBar({ value, total, muted }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
      <div className={cn('h-full rounded-full', muted ? 'bg-slate-300' : 'bg-brand-blue')} style={{ width: `${total ? (value / total) * 100 : 0}%` }} />
    </div>
  )
}

function HeadcountPanel({ headcount, departments, canViewPeople }) {
  const change = [headcount.joiners > 0 && `${headcount.joiners} joined`, headcount.exits > 0 && `${headcount.exits} leaving`].filter(Boolean).join(', ')
  return (
    <Panel title="Headcount" action={canViewPeople && <PanelLink to="/employees">Directory</PanelLink>}>
      <div className="px-5 pt-1">
        <p className="font-display text-3xl font-semibold tabular-nums text-slate-900">
          {headcount.active}<span className="ml-2 font-sans text-sm font-normal text-slate-500">active employees</span>
        </p>
        <p className="mt-0.5 text-sm text-slate-500">{change ? `${change} this month.` : 'No change this month.'}</p>
      </div>
      <ul className="space-y-3 px-5 pb-5 pt-4">
        {foldOther(departments).map((d) => (
          <li key={d.name}>
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <span className="truncate text-slate-700">{d.name}</span>
              <span className="font-medium tabular-nums text-slate-900">{d.value}</span>
            </div>
            <ShareBar value={d.value} total={headcount.active} muted={d.name === 'Unassigned' || d.name === 'Other'} />
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function PayrollPanel({ payroll }) {
  const { months, latest, previous } = payroll
  const delta = previous?.cost > 0 ? ((latest.cost - previous.cost) / previous.cost) * 100 : null
  return (
    <Panel title="Payroll cost" action={<PanelLink to="/payroll">Summary</PanelLink>}>
      <div className="px-5 pt-1">
        <p className="font-display text-3xl font-semibold tabular-nums text-slate-900">{moneyShort(latest.cost)}</p>
        <p className="mt-0.5 text-sm text-slate-500">
          {latest.label} {latest.year}{delta !== null ? `, ${Math.abs(delta).toFixed(1)}% ${delta >= 0 ? 'more' : 'less'} than ${previous.label}` : `, ${plural(latest.employees, 'employee')}`}
        </p>
      </div>
      <div className="h-[194px] px-2 pb-3 pt-4">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={months} margin={{ top: 4, right: 12, left: -6, bottom: 0 }} barGap={3} maxBarSize={22}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="label" tickLine={false} axisLine={false} tick={TICK} />
            <YAxis tickLine={false} axisLine={false} tick={TICK} tickFormatter={(v) => moneyShort(v).replace('₹', '')} width={44} />
            <Tooltip content={<ChartTooltip format={(v) => money(v)} />} cursor={CURSOR} />
            <Legend verticalAlign="top" align="right" height={24} iconType="square" iconSize={10} wrapperStyle={{ fontSize: 12, color: '#64748b' }} />
            <Bar dataKey="net" name="Net pay" fill={SERIES[0]} radius={[3, 3, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="cost" name="Cost to company" fill={SERIES[1]} radius={[3, 3, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  )
}

function BranchesPanel({ branches, total }) {
  return (
    <Panel title="By branch">
      <ul className="space-y-3 px-5 pb-5 pt-2">
        {branches.map((b) => (
          <li key={b.name}>
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <span className="truncate text-slate-700">{b.name}</span>
              <span className="font-medium tabular-nums text-slate-900">{b.value}</span>
            </div>
            <ShareBar value={b.value} total={total} />
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function JoinersPanel({ joiners }) {
  return (
    <Panel title="Recent joiners">
      <ul className="px-2 pb-2 pt-1">
        {joiners.map((j) => (
          <li key={j.id}>
            <Link to={`/employees/${j.id}`} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-slate-50">
              <Avatar name={j.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{j.name}</p>
                {(j.designation || j.department) && <p className="truncate text-xs text-slate-500">{[j.designation, j.department].filter(Boolean).join(', ')}</p>}
              </div>
              {j.date_of_joining && <span className="shrink-0 text-xs text-slate-500">{shortDay(j.date_of_joining)}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function DashboardSkeleton() {
  const block = 'animate-pulse rounded-xl bg-white ring-1 ring-slate-200/70'
  return (
    <div className="space-y-6">
      <div className={cn('h-[118px]', block)} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="h-[236px] animate-pulse rounded-xl bg-brand-navy/90 lg:col-span-2" />
        <div className={cn('h-[236px]', block)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className={cn('h-64 lg:col-span-2', block)} />
        <div className={cn('h-64', block)} />
      </div>
    </div>
  )
}
