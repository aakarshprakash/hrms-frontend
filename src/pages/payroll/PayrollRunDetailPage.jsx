import { useMemo, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, Play, RefreshCw, CheckCircle2, Lock, Unlock, Banknote, Download, Trash2, AlertTriangle, FileText, Users, Send,
  IndianRupee, Wallet, Building2, Search, FileSpreadsheet, Loader2, ArrowRight, Info, Check,
} from 'lucide-react'
import { payrollApi, openPayslipPdf, saveBlob } from '@/lib/api/payroll'
import { apiError } from '@/lib/api/axios'
import { useRole } from '@/hooks/useRole'
import { money, days, monthLabel, dateLabel, MONTHS, todayISO } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import PayslipBreakdown from '@/components/payroll/PayslipBreakdown'
import ScopeChip from '@/components/payroll/ScopeChip'
import { lopAmount } from '@/lib/payslip'
import AdjustmentsPanel from '@/components/payroll/AdjustmentsPanel'
import PayrollBlockers from '@/components/payroll/PayrollBlockers'
import { Card, Button, Modal, Field, Input, Textarea, StatusPill, StatCard, Table, Tabs, EmptyState, ErrorBanner, QueryError } from '@/components/ui/kit'
import { cn } from '@/lib/utils'

const STEPS = [
  { key: 'draft', label: 'Draft', hint: 'Inputs & adjustments' },
  { key: 'processed', label: 'Processed', hint: 'Review payslips' },
  { key: 'finalized', label: 'Finalized', hint: 'Published, attendance locked' },
  { key: 'paid', label: 'Paid', hint: 'Salaries disbursed' },
]

/** A net-pay change this large (either way) vs last month is worth a second look. */
const BIG_CHANGE = 0.1

function Stepper({ status }) {
  const current = Math.max(0, STEPS.findIndex((s) => s.key === (status === 'processing' ? 'draft' : status)))
  const done = status === 'paid'
  return (
    <ol className="grid grid-cols-4 gap-2">
      {STEPS.map((s, i) => {
        const complete = i < current || (done && i === current)
        return (
          <li key={s.key} className={cn('rounded-xl border px-3 py-2.5', complete ? 'border-emerald-200 bg-emerald-50/60' : i === current ? 'border-blue-300 bg-blue-50' : 'border-slate-200 bg-white')}>
            <div className="flex items-center gap-2">
              <span className={cn('flex h-5 w-5 items-center justify-center rounded-full text-2xs font-bold',
                complete ? 'bg-emerald-500 text-white' : i === current ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-500')}>
                {complete ? <Check size={12} aria-label="Done" /> : i + 1}
              </span>
              <span className={cn('text-sm font-semibold', i <= current ? 'text-slate-900' : 'text-slate-500')}>{s.label}</span>
            </div>
            <p className="mt-0.5 hidden text-xs text-slate-500 sm:block">{s.hint}</p>
          </li>
        )
      })}
    </ol>
  )
}

/** The one thing to do next, spelled out, with its button. */
function NextStep({ tone = 'blue', icon: Icon = Info, title, children, actions }) {
  const tones = {
    blue: 'border-blue-200 bg-blue-50/70 text-blue-900',
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    slate: 'border-slate-200 bg-slate-50 text-slate-800',
  }
  const iconTones = { blue: 'text-blue-600', amber: 'text-amber-600', green: 'text-emerald-600', slate: 'text-slate-500' }
  return (
    <div className={cn('flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center', tones[tone])}>
      <Icon size={20} className={cn('shrink-0', iconTones[tone], Icon === Loader2 && 'animate-spin')} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        {children && <p className="mt-0.5 text-xs opacity-90">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export default function PayrollRunDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { can } = useRole()
  const [tab, setTab] = useState('payslips')
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [paidOpen, setPaidOpen] = useState(false)
  const [bankOpen, setBankOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState(null)
  const [downloadError, setDownloadError] = useState(null)
  const [reopenReason, setReopenReason] = useState('')
  const [reasonMissing, setReasonMissing] = useState(false)

  const canManage = can('payroll.manage')
  const canFinalize = can('payroll.finalize')

  const { data: run, isLoading, error: loadError, refetch: refetchRun, isFetching: fetchingRun } = useQuery({
    queryKey: ['payroll-run', id],
    queryFn: () => payrollApi.getRun(id).then((r) => r.data?.data),
    // While another request is processing it, check back until it lands (or is stuck).
    refetchInterval: (q) => (q.state.data?.status === 'processing' && !q.state.data?.is_stuck ? 4000 : false),
  })
  const status = run?.status
  const stuck = !!run?.is_stuck
  const isDraft = status === 'draft' || stuck
  const editable = ['draft', 'processed'].includes(status) || stuck
  const hasPayslips = ['processed', 'finalized', 'paid'].includes(status)

  const { data: preview, isFetching: previewing } = useQuery({
    queryKey: ['payroll-preview', id],
    queryFn: () => payrollApi.previewRun(id).then((r) => r.data?.data),
    enabled: !!run && isDraft && canManage,
  })
  const { data: payslips = [] } = useQuery({
    queryKey: ['payroll-payslips', id, status],
    queryFn: () => payrollApi.listPayslips({ payroll_run_id: id, per_page: 500 }).then((r) => r.data?.data ?? []),
    enabled: hasPayslips,
  })
  const { data: variance } = useQuery({
    queryKey: ['payroll-variance', id],
    queryFn: () => payrollApi.variance(id).then((r) => r.data?.data),
    enabled: !!run && (hasPayslips || isDraft),
    staleTime: 60_000,
  })

  const refresh = (message) => {
    qc.invalidateQueries({ queryKey: ['payroll-run', id] })
    qc.invalidateQueries({ queryKey: ['payroll-payslips', id] })
    qc.invalidateQueries({ queryKey: ['payroll-preview', id] })
    qc.invalidateQueries({ queryKey: ['payroll-runs'] })
    qc.invalidateQueries({ queryKey: ['payroll-summary'] })
    setNotice(message)
  }

  // `kind` tells the buttons which one is spinning.
  const action = useMutation({
    mutationFn: ({ fn }) => fn(),
    onMutate: () => setNotice(null),
    onSuccess: (res) => { refresh(res?.data?.message); setConfirm(null) },
    onError: () => qc.invalidateQueries({ queryKey: ['payroll-run', id] }),
  })
  const busy = (kind) => action.isPending && action.variables?.kind === kind
  const process = () => action.mutate({ kind: 'process', fn: () => payrollApi.triggerRun(run.id) })

  const remove = useMutation({
    mutationFn: () => payrollApi.deleteRun(run.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['payroll-runs'] })
      qc.invalidateQueries({ queryKey: ['payroll-summary'] })
      qc.removeQueries({ queryKey: ['payroll-run', id] })
      navigate('/payroll/runs', { replace: true })
    },
  })

  const previous = useMemo(() => variance?.employees ?? {}, [variance])
  const prevPeriod = variance?.previous_period

  const rows = useMemo(() => {
    const source = hasPayslips ? payslips : (preview?.rows ?? [])
    return source.map((r) => {
      const empId = r.employee_id ?? r.employee?.id
      const prev = previous[empId]
      const net = Number(r.net_pay ?? 0)
      const change = prev ? net - prev.net : null
      return {
        ...r,
        key: r.id ?? `p-${empId}`,
        name: r.employee?.name ?? r.employee?.full_name ?? `${r.employee?.first_name ?? ''} ${r.employee?.last_name ?? ''}`.trim(),
        code: r.employee?.employee_code,
        warnings: r.warnings ?? r.breakdown_json?.warnings ?? [],
        lop: lopAmount(r.breakdown_json),
        prev,
        change,
        bigChange: prev ? (prev.net > 0 ? Math.abs(change) / prev.net >= BIG_CHANGE : net > 0) : false,
      }
    })
  }, [hasPayslips, payslips, preview, previous])

  // "New this month" / "big changes" only mean something once there was a last month to compare with.
  const counts = useMemo(() => {
    const history = rows.some((r) => r.prev)
    return {
      all: rows.length,
      warnings: rows.filter((r) => r.warnings.length > 0).length,
      changes: history ? rows.filter((r) => r.bigChange).length : 0,
      new: history ? rows.filter((r) => !r.prev).length : 0,
      lop: rows.filter((r) => Number(r.lop_days) > 0).length,
    }
  }, [rows])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return rows.filter((r) => {
      if (filter === 'warnings' && r.warnings.length === 0) return false
      if (filter === 'changes' && !r.bigChange) return false
      if (filter === 'new' && r.prev) return false
      if (filter === 'lop' && !(Number(r.lop_days) > 0)) return false
      return !term || `${r.name} ${r.code}`.toLowerCase().includes(term)
    })
  }, [rows, filter, search])

  const totals = hasPayslips ? run?.totals : preview?.totals
  // Gross at full rate and LOP among the deductions, matching the payslip.
  const lopTotal = totals?.lop_amount ?? rows.reduce((s, r) => s + r.lop, 0)
  const missingStatutory = run?.statutory_rules && !['PF', 'ESI', 'PT'].some((t) => run.statutory_rules.includes(t))
  // Last month's net for the same people, for the net-pay trend.
  const comparable = rows.filter((r) => r.prev)
  const hasHistory = comparable.length > 0
  const prevNet = comparable.reduce((s, r) => s + r.prev.net, 0)
  const curNetComparable = comparable.reduce((s, r) => s + Number(r.net_pay ?? 0), 0)
  const netTrend = comparable.length > 0 && prevNet > 0 ? (() => {
    const pct = ((curNetComparable - prevNet) / prevNet) * 100
    return { value: `${Math.abs(pct).toFixed(1)}%`, up: pct >= 0, label: `vs ${MONTHS[prevPeriod.month - 1].slice(0, 3)} for the same ${comparable.length}` }
  })() : null

  if (loadError) {
    return (
      <div className="space-y-4">
        <Link to="/payroll/runs" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft size={15} /> Payroll runs</Link>
        <Card><QueryError title="Couldn’t load this payroll run" onRetry={refetchRun} retrying={fetchingRun} error={loadError} /></Card>
      </div>
    )
  }
  if (isLoading || !run) return <div className="flex justify-center py-24"><Spinner className="h-8 w-8" /></div>

  const fileStem = `${run.year}-${String(run.month).padStart(2, '0')}-${run.branch?.name ?? run.branch_id}${run.scope !== 'all' ? `-${run.scope_label}` : ''}`
  async function download() {
    setDownloadError(null)
    try {
      const res = await payrollApi.register(run.id)
      saveBlob(res.data, `salary-register-${fileStem}.csv`, 'text/csv')
    } catch (err) {
      setNotice(null)
      setDownloadError((await blobError(err)).message)
    }
  }

  const deleteButton = canManage && editable && (
    <Button variant="ghost" icon={Trash2} className="text-rose-600 hover:bg-rose-50" onClick={() => { remove.reset(); setConfirm('delete') }}>Delete run</Button>
  )

  return (
    <div className="space-y-6">
      <Link to="/payroll/runs" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft size={15} /> Payroll runs</Link>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{monthLabel(run.month, run.year)}</h1>
            <StatusPill status={stuck ? 'failed' : status} label={stuck ? 'Stopped' : undefined} />
            <ScopeChip run={run} />
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            {run.branch?.name} · {run.branch?.payroll_days_in_month ? `${run.branch.payroll_days_in_month}-day pay basis` : 'Calendar-day pay basis'}
            {run.processed_at && ` · processed ${dateLabel(run.processed_at)}${run.run_by ? ` by ${run.run_by.name}` : ''}`}
            {run.finalized_at && ` · finalized ${dateLabel(run.finalized_at)}${run.finalized_by ? ` by ${run.finalized_by.name}` : ''}`}
            {run.paid_at && ` · paid ${dateLabel(run.paid_at)}${run.payment_reference ? ` (${run.payment_reference})` : ''}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPayslips && (
            <Button variant="secondary" icon={FileSpreadsheet} onClick={download}>Salary register</Button>
          )}
          {canManage && ['finalized', 'paid'].includes(status) && (
            <Button variant="secondary" icon={Send} loading={busy('send')}
              onClick={() => action.mutate({ kind: 'send', fn: () => payrollApi.sendPayslips(run.id) })}>Send payslips</Button>
          )}
          {canFinalize && status === 'finalized' && (
            <Button variant="secondary" icon={Unlock} onClick={() => setConfirm('reopen')}>Reopen</Button>
          )}
          {status === 'processed' && canManage && (
            <Button variant="secondary" icon={RefreshCw} loading={busy('process')} onClick={process}>Re-process</Button>
          )}
          {deleteButton}
        </div>
      </div>

      <Stepper status={status} />

      {/* What to do next */}
      {stuck ? (
        <NextStep tone="amber" icon={AlertTriangle} title="Processing stopped before it finished"
          actions={canManage && <><Button icon={Play} loading={busy('process')} onClick={process}>Process again</Button></>}>
          The server stopped while calculating this run (usually a timeout). Nothing was published to employees. Process it again, or delete the run.
        </NextStep>
      ) : status === 'processing' ? (
        <NextStep icon={Loader2} title="Calculating salaries…">
          Attendance, leave, loans and statutory deductions are being worked out for everyone in this run. This page updates on its own.
        </NextStep>
      ) : status === 'draft' ? (
        <NextStep title="Step 1 · Check the preview, then process"
          actions={canManage && <Button icon={Play} loading={busy('process')} onClick={process}>Process payroll</Button>}>
          {rows.length > 0
            ? `${rows.length} employee${rows.length === 1 ? '' : 's'} will be paid. Add one-off bonuses or deductions under Adjustments first. ${counts.warnings ? `${counts.warnings} need a look (warnings).` : ''}`
            : 'Add one-off bonuses or deductions under Adjustments, then process to calculate payslips.'}
        </NextStep>
      ) : status === 'processed' ? (
        <NextStep tone={counts.warnings ? 'amber' : 'blue'} icon={counts.warnings ? AlertTriangle : Info} title="Step 2 · Review payslips, then finalize"
          actions={canFinalize && <Button variant="success" icon={Lock} onClick={() => setConfirm('finalize')}>Finalize &amp; publish</Button>}>
          {[
            counts.warnings && <button key="w" className="font-semibold underline" onClick={() => setFilter('warnings')}>{counts.warnings} with warnings</button>,
            counts.changes && <button key="c" className="font-semibold underline" onClick={() => setFilter('changes')}>{counts.changes} changed 10%+ vs last month</button>,
            counts.new && <button key="n" className="font-semibold underline" onClick={() => setFilter('new')}>{counts.new} not paid last month</button>,
          ].filter(Boolean).reduce((acc, el, i) => (i ? [...acc, ' · ', el] : [el]), [])}
          {(counts.warnings || counts.changes || counts.new) ? '. ' : ''}
          Employees can’t see payslips until you finalize; finalizing also locks this month’s attendance.
        </NextStep>
      ) : status === 'finalized' ? (
        <NextStep title="Step 3 · Pay salaries, then mark as paid"
          actions={canFinalize && <>
            {canManage && <Button variant="secondary" icon={Download} onClick={() => setBankOpen(true)}>Bank transfer file</Button>}
            <Button variant="success" icon={Banknote} onClick={() => setPaidOpen(true)}>Mark as paid</Button>
          </>}>
          Payslips are published. Download the bank sheet and the request letter, hand them to the bank (cash and cheque staff are left out), then record the payment here.
        </NextStep>
      ) : status === 'paid' ? (
        <NextStep tone="green" icon={CheckCircle2} title={`Paid${run.paid_at ? ` on ${dateLabel(run.paid_at)}` : ''}`}
          actions={canManage && <Button variant="secondary" icon={Download} onClick={() => setBankOpen(true)}>Bank transfer file</Button>}>
          This month is closed for {run.scope === 'all' ? run.branch?.name : run.scope_label}. Payslips stay available to employees.
        </NextStep>
      ) : null}

      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> {notice}
        </div>
      )}
      <ErrorBanner error={!confirm ? action.error : null} />
      <ErrorBanner message={downloadError} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Employees" value={totals?.employees ?? totals?.employee_count ?? (rows.length || '—')} icon={Users} />
        <StatCard label="Gross pay" value={money(Number(totals?.gross ?? totals?.total_gross ?? 0) + lopTotal)} icon={IndianRupee} tone="green" />
        <StatCard label="Deductions" value={money(Number(totals?.deductions ?? totals?.total_deductions ?? 0) + lopTotal)} icon={Wallet} tone="red"
          hint={lopTotal > 0 ? `incl. loss of pay ${money(lopTotal)}` : undefined} />
        <StatCard label="Net pay" value={money(totals?.net ?? totals?.total_net)} icon={Banknote} tone="blue" trend={netTrend ?? undefined} />
        <StatCard label="Cost to company" value={money(totals?.employer_cost)} icon={Building2} tone="purple" />
      </div>

      {missingStatutory && (
        <div className="flex flex-wrap items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
          <p className="flex-1">
            <b>No PF, ESI or professional tax is set up for {run.branch?.name}</b>, so this run deducts none of them.
            Switch on the ones that apply, then re-process.
          </p>
          <Link to={`/payroll/settings?tab=statutory&branch=${run.branch_id}`} className="font-semibold text-amber-900 underline">Set up statutory rules</Link>
        </div>
      )}

      {totals && (
        <Card className="flex flex-wrap items-center gap-x-8 gap-y-2 py-3 text-sm">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Statutory</span>
          <span>PF <b>{money(Number(totals.pf_employee ?? 0) + Number(totals.pf_employer ?? 0))}</b> <span className="text-xs text-slate-500">(emp {money(totals.pf_employee)} + er {money(totals.pf_employer)})</span></span>
          <span>ESI <b>{money(Number(totals.esi_employee ?? 0) + Number(totals.esi_employer ?? 0))}</b></span>
          <span>Prof. tax <b>{money(totals.professional_tax)}</b></span>
          <span>TDS <b>{money(totals.tds)}</b></span>
          <span>LOP days <b>{days(totals.lop_days)}</b>{lopTotal > 0 && <span className="text-xs text-slate-500"> ({money(lopTotal)})</span>}</span>
        </Card>
      )}

      <Tabs value={tab} onChange={setTab} tabs={[
        { key: 'payslips', label: hasPayslips ? 'Payslips' : 'Preview', count: rows.length },
        { key: 'adjustments', label: 'Adjustments' },
      ]} />

      {tab === 'payslips' && (
        <Card padded={false}>
          <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              <Tabs variant="pills" value={filter} onChange={setFilter} tabs={[
                { key: 'all', label: 'All', count: counts.all },
                ...(counts.warnings ? [{ key: 'warnings', label: 'Warnings', count: counts.warnings }] : []),
                ...(counts.changes ? [{ key: 'changes', label: 'Big changes', count: counts.changes }] : []),
                ...(counts.new && counts.new < counts.all ? [{ key: 'new', label: 'New this month', count: counts.new }] : []),
                ...(counts.lop ? [{ key: 'lop', label: 'Loss of pay', count: counts.lop }] : []),
              ]} />
              <span className="text-xs text-slate-500">
                {hasPayslips
                  ? (status === 'processed' ? 'Under review: employees can’t see these yet.' : 'Published to employees.')
                  : 'Live preview: nothing is saved until you process the run.'}
                {previewing && <Spinner className="ml-2 inline-block h-3.5 w-3.5 align-middle" />}
              </span>
            </div>
            <div className="relative w-full lg:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input className="pl-8" placeholder="Search employee…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          <Table rows={filtered} rowKey="key" onRowClick={setSelected}
            empty={<EmptyState icon={FileText}
              title={rows.length ? 'Nobody matches this filter' : status === 'processing' ? 'Calculating…' : isDraft && !canManage ? 'Not processed yet' : 'No employees in this run'}
              description={!rows.length && run.scope !== 'all' && !status.startsWith('process') ? `Add people to ${run.scope_label} under Payroll → Payroll groups.` : undefined} />}
            columns={[
              { key: 'name', label: 'Employee', render: (r) => (
                <div className="flex items-center gap-2">
                  {r.warnings.length > 0 && <AlertTriangle size={14} className="shrink-0 text-amber-500" title={r.warnings.join(' ')} />}
                  <div><p className="font-medium text-slate-800">{r.name}</p><p className="text-xs text-slate-500">{r.code}</p></div>
                </div>
              ) },
              { key: 'payable_days', label: 'Payable days', align: 'right', render: (r) => days(r.payable_days) },
              { key: 'lop_days', label: 'LOP', align: 'right', render: (r) => <span className={Number(r.lop_days) > 0 ? 'font-medium text-rose-600' : 'text-slate-500'}>{days(r.lop_days)}</span> },
              { key: 'gross_pay', label: 'Gross', align: 'right', render: (r) => money(Number(r.gross_pay) + r.lop) },
              { key: 'total_deductions', label: 'Deductions', align: 'right', render: (r) => (
                <div><span className="text-rose-700">{money(Number(r.total_deductions) + r.lop)}</span>
                  {r.lop > 0 && <p className="text-xs text-slate-500">LOP {money(r.lop)}</p>}</div>
              ) },
              { key: 'net_pay', label: 'Net pay', align: 'right', render: (r) => <span className="font-semibold text-slate-900">{money(r.net_pay)}</span> },
              ...(hasHistory ? [{ key: 'change', label: `vs ${MONTHS[prevPeriod.month - 1].slice(0, 3)}`, align: 'right', render: (r) => <Change row={r} /> }] : []),
            ]} />
        </Card>
      )}

      {tab === 'adjustments' && <AdjustmentsPanel run={run} editable={canManage && editable} />}

      {selected && (
        <Modal size="lg" title={selected.name} subtitle={`${selected.code} · ${monthLabel(run.month, run.year)}`} onClose={() => setSelected(null)}
          footer={selected.id && <Button variant="secondary" icon={Download} onClick={() => openPayslipPdf(selected.id, { download: true })}>Download PDF</Button>}>
          {selected.prev && (
            <p className="mb-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
              Last month: net {money(selected.prev.net)}, gross {money(selected.prev.gross)}{selected.prev.lop_days > 0 ? `, ${days(selected.prev.lop_days)} LOP` : ''}.
              {' '}This month: <Change row={selected} inline />
            </p>
          )}
          <PayslipBreakdown row={selected} />
        </Modal>
      )}

      {confirm === 'finalize' && (
        <ConfirmDialog title="Finalize and publish payslips?"
          message={`${rows.length} employee${rows.length === 1 ? '' : 's'} will be able to see and download their payslips, and this month's attendance will be locked. You can reopen the run until it is marked paid.`}
          confirmLabel="Finalize" isPending={busy('finalize')} error={action.error}
          onConfirm={() => action.mutate({ kind: 'finalize', fn: () => payrollApi.finalizeRun(run.id) })} onCancel={() => { setConfirm(null); action.reset() }}>
          {counts.warnings > 0 && <p className="mt-2 text-sm font-medium text-amber-700">{counts.warnings} payslip{counts.warnings === 1 ? ' has' : 's have'} warnings.</p>}
          <PayrollBlockers data={action.error?.response?.data} />
        </ConfirmDialog>
      )}
      {confirm === 'reopen' && (
        <ConfirmDialog title="Reopen this payroll run?" message="Payslips will be hidden from employees and attendance unlocked until you finalize again. If the bank file has already gone to the bank, tell them when amounts change."
          confirmLabel="Reopen" isPending={busy('reopen')} error={action.error}
          onConfirm={() => {
            const reason = reopenReason.trim()
            setReasonMissing(!reason)
            if (reason) action.mutate({ kind: 'reopen', fn: () => payrollApi.reopenRun(run.id, reason) })
          }}
          onCancel={() => { setConfirm(null); setReopenReason(''); setReasonMissing(false); action.reset() }}>
          <Field label="Reason" required className="mt-3" error={reasonMissing ? 'Give a reason for reopening.' : undefined}>
            <Textarea value={reopenReason} maxLength={500} autoFocus placeholder="e.g. Wrong incentive amount for two employees"
              onChange={(e) => { setReopenReason(e.target.value); setReasonMissing(false) }} />
          </Field>
        </ConfirmDialog>
      )}
      {confirm === 'delete' && (
        <ConfirmDialog danger title="Delete this payroll run?"
          message={`${monthLabel(run.month, run.year)}${run.scope !== 'all' ? ` · ${run.scope_label}` : ''} · ${run.branch?.name}. Its draft payslips and adjustments are removed. Attendance, loans and advances are not affected, and you can open the month again afterwards.`}
          confirmLabel="Delete run" isPending={remove.isPending} error={remove.error}
          onConfirm={() => remove.mutate()} onCancel={() => setConfirm(null)} />
      )}
      {bankOpen && <BankExportModal run={run} rows={rows} onClose={() => setBankOpen(false)} />}
      {paidOpen && <MarkPaidModal run={run} onClose={() => setPaidOpen(false)} onDone={(m) => { setPaidOpen(false); refresh(m) }} />}
    </div>
  )
}

/** Net pay change vs last month: "New" if they weren't paid then, coloured when it moved 10%+. */
function Change({ row, inline }) {
  if (!row.prev) return <span className={cn('rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-blue-700', inline && 'ml-0')}>New</span>
  const c = Math.round(row.change)
  if (c === 0) return <span className="text-slate-500">no change</span>
  const pct = row.prev.net > 0 ? Math.round((Math.abs(c) / row.prev.net) * 100) : null
  return (
    <span className={cn('whitespace-nowrap tabular-nums', row.bigChange ? (c > 0 ? 'font-semibold text-amber-700' : 'font-semibold text-rose-600') : 'text-slate-500')}
      title={`Last month ${money(row.prev.net)}`}>
      {c > 0 ? '+' : '−'}{money(Math.abs(c))}{pct !== null && pct > 0 && <span className="ml-1 text-2xs opacity-80">({pct}%)</span>}
    </span>
  )
}

/** Reads the JSON error a blob request returns ({ message, missing? }). */
async function blobError(err) {
  if (err?.response?.data instanceof Blob) {
    try { return JSON.parse(await err.response.data.text()) } catch { /* fall through */ }
  }
  return { message: apiError(err) }
}

function BankExportModal({ run, rows, onClose }) {
  const today = todayISO()
  const [chequeNo, setChequeNo] = useState(run.payment_reference ?? '')
  const [chequeDate, setChequeDate] = useState(today)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [excluded, setExcluded] = useState([])
  const stem = `bulk-salary-${run.branch?.name ?? run.branch_id}-${run.year}-${String(run.month).padStart(2, '0')}`.toLowerCase().replace(/\s+/g, '-')

  async function get(format) {
    setBusy(format)
    setError(null)
    setExcluded([])
    try {
      const res = await payrollApi.bankExport(run.id, { format, cheque_no: chequeNo || undefined, cheque_date: chequeDate })
      // Zero-net staff are left out of the file; the API names their codes in this header.
      const codes = String(res.headers?.['x-excluded-employees'] ?? '').split(',').map((c) => c.trim()).filter(Boolean)
      setExcluded(codes.map((c) => { const r = rows.find((x) => x.code === c); return r ? `${r.name} (${c})` : c }))
      format === 'pdf'
        ? saveBlob(res.data, `${stem}-letter.pdf`, 'application/pdf')
        : saveBlob(res.data, `${stem}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    } catch (err) {
      setError(await blobError(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal size="sm" title="Bank transfer" subtitle={`${run.branch?.name} · ${monthLabel(run.month, run.year)}`} onClose={onClose}
      footer={<>
        <Button variant="secondary" icon={FileText} loading={busy === 'pdf'} disabled={!!busy} onClick={() => get('pdf')}>Request letter (PDF)</Button>
        <Button icon={FileSpreadsheet} loading={busy === 'xlsx'} disabled={!!busy} onClick={() => get('xlsx')}>Bank sheet (Excel)</Button>
      </>}>
      <div className="space-y-4">
        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
            <p>{error.message}</p>
            {error.missing?.length > 0 && <ul className="mt-1 list-disc pl-5">{error.missing.map((n) => <li key={n}>{n}</li>)}</ul>}
            <PayrollBlockers data={error} />
          </div>
        )}
        {excluded.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-600" />
            <p>{excluded.length} employee{excluded.length === 1 ? '' : 's'} with zero net pay {excluded.length === 1 ? 'was' : 'were'} left out of the file: {excluded.join(', ')}.</p>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cheque no."><Input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} placeholder="000112" /></Field>
          <Field label="Cheque date"><Input type="date" value={chequeDate} onChange={(e) => setChequeDate(e.target.value)} /></Field>
        </div>
        <p className="text-sm text-slate-500">
          Debit account: <span className="font-medium text-slate-800">{run.branch?.salary_debit_account || 'not set'}</span>
          {!run.branch?.salary_debit_account && <> · <Link to="/settings/branches" className="text-blue-600 underline">set it on the branch</Link></>}
        </p>
      </div>
    </Modal>
  )
}

function MarkPaidModal({ run, onClose, onDone }) {
  const [reference, setReference] = useState('')
  const [paidOn, setPaidOn] = useState(todayISO())
  const save = useMutation({
    mutationFn: () => payrollApi.markPaid(run.id, { payment_reference: reference || undefined, paid_on: paidOn }),
    onSuccess: (res) => onDone(res.data?.message),
  })
  return (
    <Modal size="sm" title="Mark salaries as paid" subtitle={`${money(run.totals?.net)} net to ${run.totals?.employees ?? '—'} employees`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="success" loading={save.isPending} onClick={() => save.mutate()}>Mark paid</Button></>}>
      <div className="space-y-4">
        <ErrorBanner error={save.error} />
        <Field label="Payment reference" hint="e.g. the bank's bulk NEFT batch number"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        <Field label="Paid on"><Input type="date" value={paidOn} max={todayISO()} onChange={(e) => setPaidOn(e.target.value)} /></Field>
        <p className="flex items-start gap-1.5 text-xs text-slate-500"><ArrowRight size={13} className="mt-0.5 shrink-0" /> After this the run can’t be reopened or deleted.</p>
      </div>
    </Modal>
  )
}
