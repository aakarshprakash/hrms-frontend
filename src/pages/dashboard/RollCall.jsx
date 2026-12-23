import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

/** Today's statuses in roll-call order; `cell` draws one person, `bar` the large-org fallback. */
const STATUSES = [
  { key: 'on_time', label: 'On time', cell: 'bg-brand-teal' },
  { key: 'late', label: 'Late', cell: 'bg-amber-400' },
  { key: 'not_in', label: 'Not in yet', cell: 'ring-1 ring-inset ring-white/45', bar: 'bg-white/30' },
  { key: 'on_leave', label: 'On leave', cell: 'bg-violet-400' },
  { key: 'off', label: 'Weekly off / holiday', cell: 'bg-slate-600' },
]

// Past this many people a square per person gets too small to read, so show proportions instead.
const GRID_LIMIT = 150
const RING_RADIUS = 42
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

function summary(today) {
  if (!today.scheduled) return 'No one is scheduled to work today.'
  if (!today.not_in) return `Everyone scheduled has checked in${today.late ? `, ${today.late} of them late` : ''}.`
  return `${today.not_in} still expected${today.late ? `, ${today.late} came in late` : ''}.`
}

function describe(counts) {
  return counts.filter((s) => s.value).map((s) => `${s.value} ${s.label.toLowerCase()}`).join(', ')
}

/** Share of scheduled staff who are in: on time in teal, late in amber, the rest left open. */
function PresentRing({ today }) {
  const onTime = today.scheduled ? today.on_time / today.scheduled : 0
  const late = today.scheduled ? today.late / today.scheduled : 0
  const arc = (fraction, offset, color) => (
    <circle cx="50" cy="50" r={RING_RADIUS} fill="none" stroke={color} strokeWidth="9"
      strokeDasharray={`${fraction * RING_LENGTH} ${RING_LENGTH}`} strokeDashoffset={-offset * RING_LENGTH} />
  )
  return (
    <div className="relative h-28 w-28 shrink-0">
      <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={RING_RADIUS} fill="none" stroke="rgb(255 255 255 / 0.12)" strokeWidth="9" />
        {onTime > 0 && arc(onTime, 0, '#10b981')}
        {late > 0 && arc(late, onTime, '#fbbf24')}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <p className="font-display text-2xl font-semibold tabular-nums">{today.rate === null ? '—' : `${Math.round(today.rate)}%`}</p>
        <p className="text-xs text-slate-400">present</p>
      </div>
    </div>
  )
}

function Cells({ counts, total }) {
  const size = total <= 40 ? 'h-5 w-5' : total <= 90 ? 'h-4 w-4' : 'h-3 w-3'
  const people = counts.flatMap((s) => Array.from({ length: s.value }, () => s.cell))
  return (
    <div role="img" aria-label={describe(counts)} className="mt-6 flex flex-wrap gap-1.5">
      {people.map((cell, i) => (
        <span key={i} className={cn(size, 'rounded-[4px] motion-safe:animate-[rollcall-in_360ms_ease-out_both]', cell)}
          style={{ animationDelay: `${Math.min(i * 12, 600)}ms` }} />
      ))}
    </div>
  )
}

function ProportionBar({ counts, total }) {
  return (
    <div role="img" aria-label={describe(counts)} className="mt-6 flex h-4 gap-0.5 overflow-hidden rounded-full">
      {counts.filter((s) => s.value).map((s) => (
        <span key={s.key} className={s.bar ?? s.cell} style={{ width: `${(s.value / total) * 100}%` }} />
      ))}
    </div>
  )
}

/** Today's attendance: the present rate, then a register with one square per person. */
export default function RollCall({ today }) {
  const counts = STATUSES.map((s) => ({ ...s, value: today[s.key] ?? 0 }))
  const total = counts.reduce((n, s) => n + s.value, 0)
  const checkedIn = today.on_time + today.late

  return (
    <section aria-labelledby="today-attendance" className="rounded-2xl bg-brand-navy p-6 text-white shadow-sm sm:p-7 lg:col-span-2">
      <div className="flex items-baseline justify-between gap-4">
        <div>
          <h2 id="today-attendance" className="font-display text-lg font-semibold">Today’s attendance</h2>
          <p className="text-sm text-slate-400">By each person’s own shift</p>
        </div>
        <Link to="/attendance/manage" className="shrink-0 rounded text-sm font-medium text-blue-300 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60">
          Details
        </Link>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-4">
        <PresentRing today={today} />
        <div>
          <p className="font-display text-4xl font-semibold tabular-nums tracking-tight">
            {checkedIn}<span className="ml-2 text-lg font-medium text-slate-400">of {today.scheduled} scheduled in</span>
          </p>
          <p className="mt-1 text-sm text-slate-300">{summary(today)}</p>
        </div>
      </div>

      {total > 0 && (total <= GRID_LIMIT ? <Cells counts={counts} total={total} /> : <ProportionBar counts={counts} total={total} />)}

      <ul className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
        {counts.map((s) => (
          <li key={s.key}>
            <Link to="/attendance/manage"
              className="flex items-center gap-2 rounded text-sm text-slate-300 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white/60">
              <span className={cn('h-3 w-3 rounded-[3px]', s.cell)} />
              {s.label}
              <span className="font-semibold tabular-nums text-white">{s.value}</span>
            </Link>
          </li>
        ))}
        <li className="text-sm text-slate-400">Total <span className="ml-1 font-semibold tabular-nums text-white">{total}</span></li>
      </ul>
    </section>
  )
}
