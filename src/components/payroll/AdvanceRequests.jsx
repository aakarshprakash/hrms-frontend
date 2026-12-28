import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, HandCoins, Send, X } from 'lucide-react'
import { advanceApi } from '@/lib/api/payroll'
import { apiError } from '@/lib/api/axios'
import { dateLabel, money, MONTHS } from '@/lib/format'
import { Button, Card, CardHeader, ErrorBanner, Field, Input, Modal, Select, StatusPill, Textarea } from '@/components/ui/kit'

const STATUS = { pending: ['amber', 'Waiting'], approved: ['green', 'Approved'], rejected: ['red', 'Not approved'], cancelled: ['slate', 'Cancelled'] }

/**
 * Salary advance requests. Managers: what's waiting, approve (amount, months, first recovery
 * month) or reject with a note. Everyone else: what they owe, what comes off next month, and
 * a "Request an advance" form.
 */
export default function AdvanceRequests({ manage }) {
  const qc = useQueryClient()
  const [asking, setAsking] = useState(false)
  const [deciding, setDeciding] = useState(null)
  const { data } = useQuery({
    queryKey: ['advances', manage ? 'pending' : 'mine'],
    queryFn: () => advanceApi.list(manage ? { status: 'pending' } : { mine: 1 }).then((r) => r.data),
  })
  const rows = data?.data ?? []
  const mine = data?.mine
  const cancel = useMutation({ mutationFn: (id) => advanceApi.cancel(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['advances'] }) })

  if (manage) {
    if (!rows.length) return null
    return (
      <Card padded={false}>
        <CardHeader icon={HandCoins} title={`Advance requests · ${rows.length} waiting`} subtitle="The final approval records a salary advance that payroll recovers automatically." />
        <div className="divide-y divide-slate-100">
          {rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-4 px-5 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">{r.employee?.name} <span className="text-xs font-normal text-slate-500">{r.employee?.employee_code}</span></p>
                <p className="text-sm text-slate-600">{money(r.amount)} · repay over {r.recover_months} month{r.recover_months === 1 ? '' : 's'} ({money(r.emi)}/month)</p>
                {r.reason && <p className="text-xs text-slate-500">“{r.reason}”</p>}
              </div>
              <span className="text-xs text-slate-500">{dateLabel(r.created_at)}</span>
              {r.can_decide ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" icon={X} onClick={() => setDeciding({ row: r, approve: false })}>Reject</Button>
                  <Button size="sm" variant="success" icon={Check} onClick={() => setDeciding({ row: r, approve: true })}>Approve</Button>
                </div>
              ) : r.waiting_for && <span className="text-xs text-slate-500">Waiting for {r.waiting_for}</span>}
            </div>
          ))}
        </div>
        {deciding && <DecideModal {...deciding} onClose={() => setDeciding(null)} />}
      </Card>
    )
  }

  return (
    <Card padded={false}>
      <CardHeader icon={HandCoins} title="Salary advance" subtitle="Need part of your salary early? Ask here; it comes off your next salaries."
        actions={<Button size="sm" icon={Send} onClick={() => setAsking(true)} disabled={(mine?.pending ?? 0) > 0}>Request an advance</Button>} />
      {mine && (mine.outstanding > 0 || mine.pending > 0) && (
        <div className="grid gap-3 px-5 pb-4 sm:grid-cols-2">
          <div className="rounded-lg bg-slate-50 px-3 py-2.5"><p className="text-xs text-slate-500">Still to repay</p><p className="text-lg font-semibold text-slate-900">{money(mine.outstanding)}</p></div>
          <div className="rounded-lg bg-slate-50 px-3 py-2.5"><p className="text-xs text-slate-500">Next deduction{mine.next_month ? ` (${mine.next_month})` : ''}</p><p className="text-lg font-semibold text-slate-900">{money(mine.next_deduction)}</p></div>
        </div>
      )}
      {rows.length > 0 && (
        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {rows.slice(0, 6).map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-900">{money(r.amount)} <span className="font-normal text-slate-500">over {r.recover_months} month{r.recover_months === 1 ? '' : 's'}</span></p>
                {r.decision_note && <p className="text-xs text-slate-500">“{r.decision_note}”</p>}
                {r.status === 'pending' && r.waiting_for && <p className="text-xs text-slate-500">Waiting for {r.waiting_for}</p>}
              </div>
              <span className="text-xs text-slate-500">{dateLabel(r.created_at)}</span>
              <StatusPill tone={STATUS[r.status][0]} label={STATUS[r.status][1]} />
              {r.status === 'pending' && <Button size="sm" variant="ghost" loading={cancel.isPending} onClick={() => cancel.mutate(r.id)}>Cancel</Button>}
            </div>
          ))}
        </div>
      )}
      {asking && <RequestModal onClose={() => setAsking(false)} />}
    </Card>
  )
}

function RequestModal({ onClose }) {
  const qc = useQueryClient()
  const [form, setForm] = useState({ amount: '', recover_months: '1', reason: '' })
  const ask = useMutation({
    mutationFn: () => advanceApi.request(form),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['advances'] }); onClose() },
  })
  const emi = Number(form.amount) > 0 ? Number(form.amount) / Number(form.recover_months || 1) : 0
  return (
    <Modal title="Request a salary advance" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Send} loading={ask.isPending} disabled={!(Number(form.amount) >= 100)} onClick={() => ask.mutate()}>Send request</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount (₹)" required><Input type="number" min={100} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} autoFocus /></Field>
          <Field label="Repay over">
            <Select value={form.recover_months} onChange={(e) => setForm({ ...form, recover_months: e.target.value })}>
              {[1, 2, 3, 4, 5, 6, 9, 12].map((m) => <option key={m} value={m}>{m} month{m === 1 ? '' : 's'}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Reason" hint="Optional — helps your manager decide."><Textarea rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
        {emi > 0 && <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">About {money(Math.round(emi))} will be deducted from each salary.</p>}
        <ErrorBanner error={ask.error} message={ask.error ? apiError(ask.error) : undefined} />
      </div>
    </Modal>
  )
}

function DecideModal({ row, approve, onClose }) {
  const qc = useQueryClient()
  const now = new Date()
  const [form, setForm] = useState({
    amount: String(row.amount), recover_months: String(row.recover_months),
    start_month: String(now.getMonth() + 1), start_year: String(now.getFullYear()), note: '',
  })
  const decide = useMutation({
    mutationFn: () => (approve ? advanceApi.approve(row.id, form) : advanceApi.reject(row.id, { note: form.note })),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['advances'] }); qc.invalidateQueries({ queryKey: ['loans'] }); onClose() },
  })
  return (
    <Modal title={`${approve ? 'Approve' : 'Reject'} advance · ${row.employee?.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Back</Button>
        <Button variant={approve ? 'success' : 'danger'} icon={approve ? Check : X} loading={decide.isPending} onClick={() => decide.mutate()}>{approve ? 'Approve' : 'Reject'}</Button></>}>
      <div className="space-y-4">
        {approve && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount (₹)"><Input type="number" min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
            <Field label="Recover over (months)"><Input type="number" min={1} max={24} value={form.recover_months} onChange={(e) => setForm({ ...form, recover_months: e.target.value })} /></Field>
            <Field label="First deduction in payroll of" htmlFor="advance-start-month" className="sm:col-span-2">
              <div className="flex gap-2">
                <Select id="advance-start-month" value={form.start_month} onChange={(e) => setForm({ ...form, start_month: e.target.value })}>{MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}</Select>
                <Input type="number" className="w-24" value={form.start_year} onChange={(e) => setForm({ ...form, start_year: e.target.value })} />
              </div>
            </Field>
          </div>
        )}
        <Field label={approve ? 'Note (optional)' : 'Reason (shared with the employee)'}><Textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        {row.reason && <p className="text-sm text-slate-500">They wrote: “{row.reason}”</p>}
        <ErrorBanner error={decide.error} message={decide.error ? apiError(decide.error) : undefined} />
      </div>
    </Modal>
  )
}
