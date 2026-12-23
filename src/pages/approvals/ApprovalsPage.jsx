import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Inbox, Check, CheckCheck, X, CalendarDays, Clock, Timer, HandCoins, Trophy, LogOut, ChevronDown, ChevronUp, ExternalLink, UsersRound } from 'lucide-react'
import { approvalApi, leaveApi } from '@/lib/api/leaves'
import { attendanceApi } from '@/lib/api/attendance'
import { overtimeApi } from '@/lib/api/overtime'
import { coverageApi } from '@/lib/api/coverage'
import { advanceApi, incentiveApi } from '@/lib/api/payroll'
import { exitApi } from '@/lib/api/exits'
import { dateLabel, timeLabel, money, MONTHS_SHORT } from '@/lib/format'
import { dayCount, leaveRange, lowerLabel, num } from '@/lib/leave'
import { cn } from '@/lib/utils'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader, Card, Button, Tabs, EmptyState, Textarea, ErrorBanner, Avatar, StatusPill, QueryError } from '@/components/ui/kit'
import { LeaveTypeChip } from '@/components/leave/BalanceCards'
import { LeaveDetailModal } from '@/components/leave/LeaveDetailModal'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { useRole } from '@/hooks/useRole'

const MODULES = {
  leave: { label: 'Leave', icon: CalendarDays, approve: leaveApi.approve, reject: leaveApi.reject },
  regularization: { label: 'Regularization', icon: Clock, approve: attendanceApi.approveRegularization, reject: attendanceApi.rejectRegularization },
  overtime: { label: 'Overtime', icon: Timer, approve: overtimeApi.approve, reject: overtimeApi.reject },
  // These two take the comment as `note`.
  salary_advance: { label: 'Salary advance', icon: HandCoins, approve: (id, d) => advanceApi.approve(id, { note: d.comments }), reject: (id, d) => advanceApi.reject(id, { note: d.comments }) },
  incentive: { label: 'Incentive', icon: Trophy, approve: (id, d) => incentiveApi.approve(id, { note: d.comments }), reject: (id, d) => incentiveApi.reject(id, { note: d.comments }) },
  // Its own endpoint: exits.approve plus a recent sign-in check.
  exit: { label: 'Exit & F&F', icon: LogOut, approve: (id, d) => exitApi.approve(id, { comments: d.comments }), reject: (id, d) => exitApi.reject(id, { comments: d.comments }) },
}

const REFRESH = ['approvals', 'approvals-count', 'leaves', 'leave-calendar', 'leave-summary', 'regularizations', 'overtime', 'advances', 'loans', 'incentives', 'exits', 'employee-exit', 'dashboard-overview']

/**
 * Everything waiting on me: requests whose current approval step is mine
 * (as the employee's manager, HR, or an admin acting for them).
 */
export default function ApprovalsPage() {
  const [params] = useSearchParams()
  const { can } = useRole()
  // Exits need exits.approve; every other module needs leaves.approve.
  const shown = Object.keys(MODULES).filter((key) => can(key === 'exit' ? 'exits.approve' : 'leaves.approve'))
  const [tab, setTab] = useState(() => (shown.includes(params.get('tab')) ? params.get('tab') : shown[0]))
  const [scope, setScope] = useState('mine')
  const [openLeave, setOpenLeave] = useState(null)

  const [confirmAll, setConfirmAll] = useState(false)

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['approvals'],
    queryFn: () => approvalApi.inbox().then((r) => r.data.data),
  })
  // "Assigned to me": the step names me. "All": also what I may step in on.
  const visible = (list = []) => (scope === 'mine' ? list.filter((i) => i.designated) : list)
  const items = visible(data?.[tab])
  const standIns = Object.keys(MODULES).reduce((n, k) => n + (data?.[k] ?? []).filter((i) => !i.designated).length, 0)
  const qc = useQueryClient()
  const approveAll = useMutation({
    mutationFn: () => incentiveApi.approveAll(items.map((i) => i.id)),
    onSuccess: () => {
      setConfirmAll(false)
      REFRESH.forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
    },
  })

  return (
    <div className="space-y-5">
      <PageHeader icon={Inbox} title="Approvals" subtitle="Requests waiting for your decision."
        actions={(standIns > 0 || scope === 'all') && (
          <div className="flex rounded-xl bg-slate-100 p-1">
            {[['mine', 'Assigned to me'], ['all', `Everything I can act on`]].map(([key, label]) => (
              <button key={key} onClick={() => setScope(key)}
                className={cn('rounded-lg px-3 py-1.5 text-sm font-medium', scope === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700')}>
                {label}
              </button>
            ))}
          </div>
        )} />

      <Tabs value={tab} onChange={setTab} tabs={shown.map((key) => ({ key, label: MODULES[key].label, count: visible(data?.[key]).length }))} />

      {isLoading ? <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div> : isError ? (
        <Card><QueryError title="Couldn’t load your approvals" description="Check your connection and try again. Nothing was approved or rejected." onRetry={refetch} retrying={isFetching} error={error} /></Card>
      ) : items.length === 0 ? (
        <Card><EmptyState icon={Inbox} title="You’re all caught up"
          description={scope === 'mine' && standIns > 0
            ? `Nothing assigned to you. ${standIns} request(s) are waiting on other approvers — switch to “Everything I can act on” to step in.`
            : `No ${MODULES[tab].label.toLowerCase()} requests are waiting for you.`} /></Card>
      ) : (
        <div className="space-y-3">
          {tab === 'incentive' && items.length > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
              <p className="text-sm text-slate-600">{items.length} incentive lines · {money(items.reduce((n, i) => n + Number(i.amount), 0))}</p>
              <Button size="sm" variant="success" icon={CheckCheck} onClick={() => setConfirmAll(true)}>Approve all</Button>
            </div>
          )}
          {items.map((item) => <RequestCard key={`${tab}-${item.id}`} item={item} module={tab} onDetails={tab === 'leave' ? () => setOpenLeave(item.id) : undefined} />)}
        </div>
      )}

      {openLeave && <LeaveDetailModal leaveId={openLeave} onClose={() => setOpenLeave(null)} />}
      {confirmAll && (
        <ConfirmDialog title="Approve all incentives?"
          message={`This approves ${items.length} incentive lines totalling ${money(items.reduce((n, i) => n + Number(i.amount), 0))}. They will be paid in payroll.`}
          confirmLabel="Approve all" isPending={approveAll.isPending} error={approveAll.error}
          onConfirm={() => approveAll.mutate()} onCancel={() => { setConfirmAll(false); approveAll.reset() }} />
      )}
    </div>
  )
}

/** Warns the approver when this leave would take a team below its minimum staffing. */
function CoverageWarning({ leaveId }) {
  const { data = [] } = useQuery({
    queryKey: ['leave-coverage', leaveId],
    queryFn: () => coverageApi.leaveImpact(leaveId).then((r) => r.data.data),
    staleTime: 60_000,
  })
  if (!data.length) return null

  return (
    <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <p className="flex items-center gap-1.5 font-semibold"><UsersRound size={13} /> Team coverage</p>
      {data.slice(0, 4).map((d) => (
        <p key={`${d.rule}-${d.date}`} className="mt-0.5">
          {d.rule} would have <b>{d.expected}</b> of the minimum {d.required} on {dateLabel(d.date)}.
        </p>
      ))}
      {data.length > 4 && <p className="mt-0.5">…and {data.length - 4} more day(s).</p>}
    </div>
  )
}

function RequestCard({ item, module, onDetails }) {
  const qc = useQueryClient()
  const [expanded, setExpanded] = useState(false)
  const [comments, setComments] = useState('')
  const [needReason, setNeedReason] = useState(false)
  const m = MODULES[module]
  // A rejection must tell the employee why: the first click opens the comment box instead.
  const reject = () => {
    if (comments.trim()) return act.mutate('reject')
    setExpanded(true)
    setNeedReason(true)
  }

  const act = useMutation({
    mutationFn: (action) => m[action](item.id, { comments: comments || undefined }),
    onSuccess: () => {
      REFRESH.forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
    },
  })

  const e = item.employee

  return (
    <Card padded={false} className="overflow-hidden">
      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 flex-1 gap-3">
          <Avatar name={e?.name} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="font-semibold text-slate-900">{e?.name}</p>
              <span className="text-xs text-slate-500">{e?.employee_code}{e?.designation && ` · ${e.designation}`}{e?.branch && ` · ${e.branch}`}</span>
            </div>

            {module === 'leave' && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <LeaveTypeChip type={item.leave_type} />
                <span className="font-medium text-slate-800">{leaveRange(item, { year: true })}</span>
                <span className="text-slate-500">{dayCount(item.days)}</span>
                {item.leave_type && !item.leave_type.paid && <StatusPill tone="red" dot={false} label="Unpaid" />}
                {item.balance !== null && item.balance !== undefined && (
                  <span className={cn('text-xs', Number(item.balance) < Number(item.days) ? 'font-semibold text-rose-600' : 'text-slate-500')}>
                    Balance {num(item.balance)}
                  </span>
                )}
              </div>
            )}
            {module === 'regularization' && (
              <p className="mt-1.5 text-sm text-slate-700">
                <span className="font-medium">{dateLabel(item.date)}</span>
                <span className="text-slate-500"> · In {timeLabel(item.requested_check_in)} · Out {timeLabel(item.requested_check_out)}</span>
              </p>
            )}
            {module === 'overtime' && (
              <p className="mt-1.5 text-sm text-slate-700">
                <span className="font-medium">{dateLabel(item.date)}</span>
                <span className="text-slate-500"> · {num(item.hours)} hour(s)</span>
              </p>
            )}

            {module === 'salary_advance' && (
              <p className="mt-1.5 text-sm text-slate-700">
                <span className="font-medium">{money(item.amount)}</span>
                <span className="text-slate-500"> · repay over {item.recover_months} month(s), {money(Number(item.amount) / Math.max(1, item.recover_months))}/month</span>
              </p>
            )}
            {module === 'incentive' && (
              <p className="mt-1.5 text-sm text-slate-700">
                <span className="font-medium">{money(item.amount)}</span>
                <span className="text-slate-500"> · {item.component?.name ?? 'Incentive'} for {MONTHS_SHORT[item.month - 1]} {item.year}
                  {item.quantity != null && item.rate != null && ` · ${num(item.quantity)} × ${money(item.rate)}`}</span>
              </p>
            )}
            {module === 'exit' && (
              <p className="mt-1.5 text-sm text-slate-700">
                <span className="font-medium">Net {money(item.net_settlement)}</span>
                <span className="text-slate-500"> · {String(item.type ?? 'exit').replaceAll('_', ' ')} · last day {dateLabel(item.last_working_day)}</span>
                <Link to={`/employees/${item.employee_id}`} className="ml-2 text-xs font-medium text-blue-600 hover:underline">Open settlement</Link>
              </p>
            )}
            {module === 'incentive' && item.note && <p className="mt-1.5 text-sm text-slate-500">{item.note}</p>}

            {item.reason && <p className="mt-1.5 line-clamp-2 text-sm text-slate-500">“{item.reason}”</p>}
            {module === 'leave' && <CoverageWarning leaveId={item.id} />}
            {item.step && (
              <p className="mt-1.5 text-xs text-slate-500">
                {item.step.of > 1 ? `Step ${item.step.number} of ${item.step.of} · ` : ''}Waiting for {lowerLabel(item.step.waiting_for)} · submitted {dateLabel(item.created_at)}
                {!item.designated && <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-500">you’d be stepping in</span>}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" icon={X} loading={act.isPending && act.variables === 'reject'} disabled={act.isPending} onClick={reject}>Reject</Button>
            <Button variant="success" size="sm" icon={Check} loading={act.isPending && act.variables === 'approve'} disabled={act.isPending} onClick={() => act.mutate('approve')}>Approve</Button>
          </div>
          <div className="flex gap-3">
            <button onClick={() => setExpanded((v) => !v)} className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-700">
              Add comment {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
            {onDetails && (
              <button onClick={onDetails} className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700">
                Details <ExternalLink size={11} />
              </button>
            )}
          </div>
        </div>
      </div>

      {(expanded || needReason || act.error) && (
        <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-4 py-3">
          <ErrorBanner error={act.error} />
          {needReason && !comments.trim() && <p className="text-sm font-medium text-rose-700">Add a reason to reject, then press Reject again.</p>}
          {expanded && <Textarea rows={2} autoFocus={needReason} value={comments} onChange={(ev) => setComments(ev.target.value)}
            aria-label={needReason ? 'Reason for rejecting' : 'Comment'}
            placeholder={needReason ? 'Reason for rejecting — shown to the employee' : 'Comment (optional) — kept with your decision and shown to the employee'} />}
        </div>
      )}
    </Card>
  )
}
