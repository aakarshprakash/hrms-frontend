import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { CalendarPlus, Wallet, ChevronRight, Trash2, Layers, AlertTriangle, Users } from 'lucide-react'
import { payrollApi, payrollGroupApi } from '@/lib/api/payroll'
import { branchApi } from '@/lib/api/departments'
import { useRole } from '@/hooks/useRole'
import { money, monthLabel, MONTHS } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import ScopeChip from '@/components/payroll/ScopeChip'
import { PageHeader, Card, Button, IconButton, Modal, Field, Select, Toggle, StatusPill, EmptyState, ErrorBanner, QueryError } from '@/components/ui/kit'
import { cn } from '@/lib/utils'

/** What a run is waiting for, in a few words. */
function nextStep(run) {
  if (run.is_stuck) return { text: 'Stopped part-way: process again', tone: 'text-amber-700' }
  switch (run.status) {
    case 'draft': return { text: 'Next: process', tone: 'text-slate-500' }
    case 'processing': return { text: 'Calculating…', tone: 'text-blue-600' }
    case 'processed': return { text: run.totals?.warnings ? `Review ${run.totals.warnings} warning(s), then finalize` : 'Next: review & finalize', tone: run.totals?.warnings ? 'text-amber-700' : 'text-blue-700' }
    case 'finalized': return { text: 'Next: pay & mark paid', tone: 'text-indigo-700' }
    default: return { text: 'Done', tone: 'text-emerald-700' }
  }
}

const canDelete = (run) => ['draft', 'processed'].includes(run.status) || run.is_stuck

export default function PayrollRunPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { can } = useRole()
  const canManage = can('payroll.manage')
  const [year, setYear] = useState(new Date().getFullYear())
  const [creating, setCreating] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const { data: runs = [], isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['payroll-runs', year],
    queryFn: () => payrollApi.listRuns({ year }).then((r) => r.data?.data ?? []),
  })

  const remove = useMutation({
    mutationFn: (run) => payrollApi.deleteRun(run.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payroll-runs'] })
      qc.invalidateQueries({ queryKey: ['payroll-summary'] })
      setDeleting(null)
    },
  })

  // One card per month; inside it, one row per branch (and per group when a branch pays by group).
  const months = useMemo(() => {
    const groups = new Map()
    for (const run of runs) {
      const key = `${run.year}-${String(run.month).padStart(2, '0')}`
      if (!groups.has(key)) groups.set(key, { key, month: run.month, year: run.year, runs: [] })
      groups.get(key).runs.push(run)
    }
    for (const g of groups.values()) {
      g.runs.sort((a, b) => (a.branch?.name ?? '').localeCompare(b.branch?.name ?? '') || (a.scope_label ?? '').localeCompare(b.scope_label ?? ''))
    }
    return [...groups.values()].sort((a, b) => b.key.localeCompare(a.key))
  }, [runs])

  const years = Array.from({ length: 4 }, (_, i) => new Date().getFullYear() - i)

  return (
    <div>
      <PageHeader icon={Wallet} title="Payroll runs"
        subtitle="Process, review, finalize and pay: one run per branch per month, or one per payroll group."
        actions={<>
          <Select className="w-auto" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </Select>
          {canManage && <Link to="/payroll/groups"><Button variant="secondary" icon={Layers}>Payroll groups</Button></Link>}
          {canManage && <Button icon={CalendarPlus} onClick={() => setCreating(true)}>New payroll</Button>}
        </>} />

      {isLoading ? <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div> : error ? (
        <Card><QueryError title="Couldn’t load payroll runs" onRetry={refetch} retrying={isFetching} error={error} /></Card>
      ) : months.length === 0 ? (
        <Card><EmptyState icon={Wallet} title={`No payroll runs in ${year}`} description="Open a month to start preparing salaries."
          action={canManage && <Button icon={CalendarPlus} onClick={() => setCreating(true)}>New payroll</Button>} /></Card>
      ) : (
        <div className="space-y-4">
          {months.map((group) => {
            const net = group.runs.reduce((sum, r) => sum + Number(r.totals?.net ?? 0), 0)
            const paid = group.runs.filter((r) => r.status === 'paid').length
            const branchCount = new Set(group.runs.map((r) => r.branch_id)).size
            return (
              <Card key={group.key} padded={false}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 flex-col items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-700">
                      <span className="text-2xs font-bold uppercase leading-none">{MONTHS[group.month - 1].slice(0, 3)}</span>
                      <span className="text-sm font-bold leading-tight">{group.year}</span>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900">{monthLabel(group.month, group.year)}</p>
                      <p className="text-xs text-slate-500">
                        {branchCount} branch{branchCount === 1 ? '' : 'es'}
                        {group.runs.length > branchCount && ` · ${group.runs.length} runs`}
                        {net > 0 ? ` · net pay ${money(net)}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 w-28 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(paid / group.runs.length) * 100}%` }} />
                    </div>
                    <span className="text-xs font-medium text-slate-500">{paid}/{group.runs.length} paid</span>
                  </div>
                </div>
                <div className="divide-y divide-slate-100">
                  {group.runs.map((run) => {
                    const step = nextStep(run)
                    return (
                      <div key={run.id} className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50">
                        <button onClick={() => navigate(`/payroll/runs/${run.id}`)} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-medium text-slate-800">{run.branch?.name ?? `Branch #${run.branch_id}`}</p>
                              <ScopeChip run={run} />
                            </div>
                            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                              {run.payslips_count > 0 && <span>{run.payslips_count} payslip{run.payslips_count === 1 ? '' : 's'} ·</span>}
                              <span className={cn('font-medium', step.tone)}>{run.is_stuck && <AlertTriangle size={11} className="mr-0.5 inline" />}{step.text}</span>
                            </p>
                          </div>
                          <span className="hidden w-32 text-right text-sm font-semibold tabular-nums text-slate-700 sm:block">{run.totals?.net ? money(run.totals.net) : '—'}</span>
                          <StatusPill status={run.is_stuck ? 'failed' : run.status} label={run.is_stuck ? 'Stopped' : undefined} className="w-24 justify-center" />
                        </button>
                        {canManage && canDelete(run)
                          ? <IconButton icon={Trash2} label="Delete run" tone="danger" className="opacity-60 group-hover:opacity-100" onClick={() => { remove.reset(); setDeleting(run) }} />
                          : <span className="w-[27px]" />}
                        <ChevronRight size={16} className="text-slate-300" />
                      </div>
                    )
                  })}
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {creating && <NewRunModal onClose={() => setCreating(false)} onCreated={(run) => navigate(Array.isArray(run) ? '/payroll/runs' : `/payroll/runs/${run.id}`)} />}
      {deleting && (
        <ConfirmDialog danger title="Delete this payroll run?"
          message={`${monthLabel(deleting.month, deleting.year)} · ${deleting.branch?.name ?? ''}${deleting.scope !== 'all' ? ` · ${deleting.scope_label}` : ''}. Draft payslips and adjustments are removed; attendance, loans and advances are not affected.`}
          confirmLabel="Delete run" isPending={remove.isPending} error={remove.error}
          onConfirm={() => remove.mutate(deleting)} onCancel={() => setDeleting(null)} />
      )}
    </div>
  )
}

function NewRunModal({ onClose, onCreated }) {
  const qc = useQueryClient()
  const now = new Date()
  // Salary is processed after the month ends, so default to last month.
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const [month, setMonth] = useState(lastMonth.getMonth() + 1)
  const [year, setYear] = useState(lastMonth.getFullYear())
  const [allBranches, setAllBranches] = useState(true)
  const [branchId, setBranchId] = useState('')
  // all | ungrouped | g{id}
  const [payFor, setPayFor] = useState('all')

  const { data: branches = [] } = useQuery({ queryKey: ['branches'], queryFn: () => branchApi.list().then((r) => r.data?.data ?? []) })
  const single = branches.length === 1
  const effectiveBranch = single ? String(branches[0].id) : (!allBranches ? branchId : '')

  const { data: groupsData } = useQuery({
    queryKey: ['payroll-groups', 'run-modal', effectiveBranch],
    queryFn: () => payrollGroupApi.list({ branch_id: effectiveBranch }).then((r) => r.data),
    enabled: !!effectiveBranch,
  })
  const groups = groupsData?.data ?? []
  const ungroupedCount = Number(groupsData?.ungrouped?.[effectiveBranch] ?? 0)


  const scope = payFor === 'all' ? 'all' : payFor === 'ungrouped' ? 'ungrouped' : 'group'
  const groupId = scope === 'group' ? Number(payFor.slice(1)) : undefined
  const byBranch = !single && allBranches && scope === 'all'

  const create = useMutation({
    mutationFn: () => payrollApi.createRun({
      month, year,
      ...(byBranch ? { all_branches: true } : { branch_id: Number(effectiveBranch) }),
      scope, payroll_group_id: groupId,
    }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['payroll-runs'] })
      qc.invalidateQueries({ queryKey: ['payroll-summary'] })
      onCreated(res.data?.data)
    },
  })

  const selectedGroup = groups.find((g) => g.id === groupId)

  return (
    <Modal size="sm" title="New payroll" subtitle="Opens the month as a draft; nothing is computed until you process it." onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={create.isPending} disabled={!byBranch && !effectiveBranch} onClick={() => create.mutate()}>Create</Button></>}>
      <div className="space-y-4">
        <ErrorBanner error={create.error} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Month"><Select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select></Field>
          <Field label="Year"><Select value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => <option key={y} value={y}>{y}</option>)}</Select></Field>
        </div>
        {!single && <Toggle checked={allBranches} onChange={(v) => { setAllBranches(v); setPayFor('all') }} label="All my branches" description="One run per branch for all its employees; months already opened are skipped." />}
        {!single && !allBranches && (
          <Field label="Branch" required>
            <Select value={branchId} onChange={(e) => { setBranchId(e.target.value); setPayFor('all') }}>
              <option value="">Select a branch…</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        {effectiveBranch && groups.length > 0 && (
          <Field label="Pay for" hint={scope === 'all'
            ? 'Everyone in the branch. You can’t also run groups for this month.'
            : scope === 'ungrouped'
              ? `${ungroupedCount} active employee${ungroupedCount === 1 ? '' : 's'} not in any payroll group.`
              : `${selectedGroup?.employees_count ?? 0} employee${selectedGroup?.employees_count === 1 ? '' : 's'} in ${selectedGroup?.name}.`}>
            <Select value={payFor} onChange={(e) => setPayFor(e.target.value)}>
              <option value="all">All employees</option>
              {groups.map((g) => <option key={g.id} value={`g${g.id}`}>{g.name} ({g.employees_count})</option>)}
              {ungroupedCount > 0 && <option value="ungrouped">Not in any group ({ungroupedCount})</option>}
            </Select>
          </Field>
        )}
        {effectiveBranch && groups.length === 0 && groupsData && (
          <p className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
            <Users size={14} className="mt-0.5 shrink-0" />
            <span>Pays everyone in the branch. To pay office staff and workers separately, <Link to="/payroll/groups" className="font-medium text-blue-700 hover:underline">set up payroll groups</Link>.</span>
          </p>
        )}
      </div>
    </Modal>
  )
}
