import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Trophy, Send, Check, X, Trash2 } from 'lucide-react'
import { incentiveApi } from '@/lib/api/payroll'
import { employeeApi } from '@/lib/api/employees'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { money, MONTHS } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { PageHeader, Card, CardHeader, Button, IconButton, Field, Input, Select, StatusPill, EmptyState, ErrorBanner } from '@/components/ui/kit'

const STATUS = { pending: ['amber', 'Waiting'], approved: ['green', 'Approved'], rejected: ['red', 'Rejected'] }
const REFRESH = ['incentives', 'approvals', 'approvals-count']

/**
 * Monthly incentives: pick the month and the component, type a quantity (e.g.
 * bikes sold) or an amount per person, send for approval. Approved lines are
 * paid with that month's salary.
 */
export default function IncentivesPage() {
  const branches = useAuthStore((s) => s.branches)
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const [branchId, setBranchId] = useState(String(activeBranchId ?? branches[0]?.id ?? ''))
  const [period, setPeriod] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() + 1 } })
  const { can } = useRole()

  const params = { branch_id: branchId, ...period }
  const { data, isLoading } = useQuery({
    queryKey: ['incentives', params],
    queryFn: () => incentiveApi.list(params).then((r) => r.data),
    enabled: !!branchId,
  })

  return (
    <div className="space-y-5">
      <PageHeader icon={Trophy} title="Incentives" subtitle="Enter the month’s incentives. Approved ones are paid with that month’s salary."
        actions={(
          <div className="flex flex-wrap gap-2">
            {branches.length > 1 && (
              <Select className="w-auto" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            )}
            <Select className="w-auto" value={period.month} onChange={(e) => setPeriod((p) => ({ ...p, month: Number(e.target.value) }))}>
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </Select>
            <Select className="w-auto" value={period.year} onChange={(e) => setPeriod((p) => ({ ...p, year: Number(e.target.value) }))}>
              {[period.year - 1, period.year, period.year + 1].map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </div>
        )} />

      {isLoading ? <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div> : (
        <>
          {can('payroll.manage') && <EntryGrid key={`${branchId}-${period.year}-${period.month}`} branchId={branchId} period={period} components={data?.components ?? []} />}
          <Entered rows={data?.data ?? []} totals={data?.totals} canManage={can('payroll.manage')} />
        </>
      )}
    </div>
  )
}

function EntryGrid({ branchId, period, components }) {
  const qc = useQueryClient()
  const [componentId, setComponentId] = useState('')
  const [rate, setRate] = useState('')
  const [lines, setLines] = useState({})
  const component = componentId || components.find((c) => c.is_variable)?.id || components[0]?.id || ''

  const { data: employees = [] } = useQuery({
    queryKey: ['employees', 'incentive-grid', branchId],
    queryFn: () => employeeApi.list({ branch_id: branchId, status: 'active', per_page: 200, fields: 'lite' }).then((r) => r.data.data ?? []),
    enabled: !!branchId,
  })

  const set = (id, patch) => setLines((l) => ({ ...l, [id]: { ...l[id], ...patch } }))
  const typed = (v) => v !== undefined && v !== ''
  // A typed amount wins; otherwise quantity x (the row's rate, or the common rate).
  const amountOf = (l = {}) => (typed(l.amount) ? Number(l.amount) || 0
    : (Number(l.quantity) || 0) * (Number(typed(l.rate) ? l.rate : rate) || 0))
  const filled = employees.filter((e) => amountOf(lines[e.id]) > 0)
  const total = filled.reduce((n, e) => n + amountOf(lines[e.id]), 0)

  const send = useMutation({
    mutationFn: () => incentiveApi.create({
      ...period, component_id: component,
      lines: filled.map((e) => {
        const l = lines[e.id] ?? {}
        return typed(l.amount)
          ? { employee_id: e.id, amount: Number(l.amount), note: l.note || undefined }
          : { employee_id: e.id, quantity: Number(l.quantity), rate: Number(typed(l.rate) ? l.rate : rate), note: l.note || undefined }
      }),
    }),
    onSuccess: () => { setLines({}); REFRESH.forEach((k) => qc.invalidateQueries({ queryKey: [k] })) },
  })

  if (!components.length) {
    return <Card><EmptyState icon={Trophy} title="No earning components" description="Add an earning component such as “Sales Incentive” in Pay Settings first." /></Card>
  }

  return (
    <Card padded={false}>
      <CardHeader icon={Send} title={`Enter incentives · ${MONTHS[period.month - 1]} ${period.year}`}
        subtitle="Type a quantity (it uses the rate) or an amount. Empty rows are ignored." />
      <div className="grid gap-3 border-b border-slate-100 px-5 pb-4 sm:grid-cols-3">
        <Field label="Pay as">
          <Select value={component} onChange={(e) => setComponentId(Number(e.target.value))}>
            {components.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Rate per unit (optional)" hint="e.g. ₹500 per vehicle sold">
          <Input type="number" min="0" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="0" />
        </Field>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/80 text-left text-xs font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-4 py-2.5">Employee</th><th className="w-24 px-2 py-2.5">Qty</th><th className="w-28 px-2 py-2.5">Rate</th>
              <th className="w-32 px-2 py-2.5">Amount</th><th className="px-2 py-2.5">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {employees.map((e) => {
              const l = lines[e.id] ?? {}
              const calc = amountOf(l)
              return (
                <tr key={e.id}>
                  <td className="px-4 py-2"><p className="font-medium text-slate-900">{e.full_name}</p><p className="text-xs text-slate-500">{e.employee_code}</p></td>
                  <td className="px-2 py-2"><Input type="number" min="0" value={l.quantity ?? ''} onChange={(ev) => set(e.id, { quantity: ev.target.value })} aria-label={`Quantity for ${e.full_name}`} /></td>
                  <td className="px-2 py-2"><Input type="number" min="0" value={l.rate ?? ''} placeholder={rate} onChange={(ev) => set(e.id, { rate: ev.target.value })} aria-label={`Rate for ${e.full_name}`} /></td>
                  <td className="px-2 py-2"><Input type="number" min="0" value={l.amount ?? ''} placeholder={calc ? String(calc) : ''} onChange={(ev) => set(e.id, { amount: ev.target.value })} aria-label={`Amount for ${e.full_name}`} /></td>
                  <td className="px-2 py-2"><Input value={l.note ?? ''} maxLength={255} onChange={(ev) => set(e.id, { note: ev.target.value })} aria-label={`Note for ${e.full_name}`} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="space-y-2 border-t border-slate-100 px-5 py-3">
        <ErrorBanner error={send.error} />
        {send.isSuccess && <p className="text-sm text-emerald-700">{send.data?.data?.message}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">{filled.length} employee(s) · <span className="font-semibold text-slate-900">{money(total)}</span></p>
          <Button icon={Send} disabled={!filled.length} loading={send.isPending} onClick={() => send.mutate()}>Send for approval</Button>
        </div>
      </div>
    </Card>
  )
}

function Entered({ rows, totals, canManage }) {
  const qc = useQueryClient()
  const [removing, setRemoving] = useState(null)
  const act = useMutation({
    mutationFn: ({ id, action }) => (action === 'remove' ? incentiveApi.remove(id) : incentiveApi[action](id, {})),
    onSuccess: () => REFRESH.forEach((k) => qc.invalidateQueries({ queryKey: [k] })),
  })

  return (
    <Card padded={false}>
      <CardHeader icon={Trophy} title="This month"
        subtitle={totals ? `Approved ${money(totals.approved)} · waiting ${money(totals.pending)}` : undefined} />
      <ErrorBanner error={act.error} />
      {rows.length === 0 ? <EmptyState title="Nothing entered for this month yet" /> : (
        <div className="divide-y divide-slate-100">
          {rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">{r.employee?.name} <span className="text-xs font-normal text-slate-500">{r.employee?.employee_code}</span></p>
                <p className="text-slate-600">
                  {money(r.amount)} · {r.component?.name}
                  {r.quantity != null && r.rate != null && <span className="text-slate-500"> ({r.quantity} × {money(r.rate)})</span>}
                  {r.note && <span className="text-slate-500"> · {r.note}</span>}
                </p>
                {r.status === 'pending' && r.waiting_for && <p className="text-xs text-slate-500">Waiting for {r.waiting_for}</p>}
              </div>
              <StatusPill tone={STATUS[r.status]?.[0] ?? 'slate'} label={STATUS[r.status]?.[1] ?? r.status} />
              {r.can_decide && (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" icon={X} disabled={act.isPending} onClick={() => act.mutate({ id: r.id, action: 'reject' })}>Reject</Button>
                  <Button size="sm" variant="success" icon={Check} disabled={act.isPending} onClick={() => act.mutate({ id: r.id, action: 'approve' })}>Approve</Button>
                </div>
              )}
              {canManage && r.status !== 'approved' && (
                <IconButton icon={Trash2} label="Remove" tone="danger" disabled={act.isPending} onClick={() => setRemoving(r)} />
              )}
            </div>
          ))}
        </div>
      )}
      {removing && (
        <ConfirmDialog danger title="Remove this incentive?"
          message={`${money(removing.amount)} ${removing.component?.name ?? 'incentive'} for ${removing.employee?.name ?? 'this employee'} will be deleted.`}
          confirmLabel="Remove" isPending={act.isPending}
          onConfirm={() => act.mutate({ id: removing.id, action: 'remove' }, { onSettled: () => setRemoving(null) })}
          onCancel={() => setRemoving(null)} />
      )}
    </Card>
  )
}
