import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Download, Plus, Send, Save, CheckCircle2, XCircle, Ban, Wallet, Trash2, Undo2 } from 'lucide-react'
import { exitApi, downloadExitPdf } from '@/lib/api/exits'
import { useRole } from '@/hooks/useRole'
import { Button, IconButton, Card, CardHeader, Modal, Field, Input, Select, Textarea, StatusPill, ErrorBanner } from '@/components/ui/kit'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { money, dateLabel, todayISO } from '@/lib/format'

const EXIT_TYPES = [
  ['resignation', 'Resigned'], ['termination', 'Terminated'], ['contract_ended', 'Contract ended'],
  ['absconding', 'Stopped coming'], ['other', 'Other'],
]
// No longer offered, but older exits may carry them.
const LEGACY_TYPES = { retirement: 'Retired', death: 'Death' }
const NOTICE_ACTIONS = [['waive', 'Waive the shortfall'], ['recover', 'Recover the shortfall'], ['pay', 'Pay in lieu of notice']]

const STATUS = {
  initiated: { label: 'Initiated', tone: 'blue' },
  draft: { label: 'Settlement draft', tone: 'slate' },
  pending: { label: 'Awaiting approval', tone: 'amber' },
  approved: { label: 'Approved · in payroll', tone: 'green' },
  rejected: { label: 'Sent back to HR', tone: 'red' },
  closed: { label: 'Closed', tone: 'indigo' },
  cancelled: { label: 'Cancelled', tone: 'slate' },
}
const EDITABLE = ['initiated', 'draft', 'rejected']

export function ExitStatusPill({ status }) {
  const s = STATUS[status] ?? { label: status }
  return <StatusPill status={status} label={s.label} tone={s.tone} />
}

const today = () => todayISO()
const errText = (e) => e?.response?.data?.message ?? null

/** "Initiate exit" from the employee header. The login keeps working until the last working day. */
export function InitiateExitModal({ employee, onClose, onDone }) {
  const [form, setForm] = useState({
    type: 'resignation', resignation_date: today(), last_working_day: '', reason: '',
    notice_period_days: employee.notice_period_days ?? 30, notice_action: 'waive',
  })
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const save = useMutation({
    mutationFn: () => exitApi.initiate(employee.id, { ...form, notice_period_days: Number(form.notice_period_days) || 0 }),
    onSuccess: (res) => onDone?.(res.data.data),
  })

  return (
    <Modal title={`Initiate exit · ${employee.first_name} ${employee.last_name ?? ''}`} subtitle="The login stays active until the last working day; payroll prorates the final month."
      onClose={onClose} footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={save.isPending} disabled={!form.last_working_day} onClick={() => save.mutate()}>Initiate exit</Button>
      </>}>
      <ExitFields form={form} set={set} />
      <ErrorBanner className="mt-3" message={errText(save.error)} />
    </Modal>
  )
}

function ExitFields({ form, set, disabled }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Why" required>
        <Select value={form.type} onChange={set('type')} disabled={disabled}>
          {LEGACY_TYPES[form.type] && <option value={form.type}>{LEGACY_TYPES[form.type]}</option>}
          {EXIT_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </Field>
      <Field label="Resignation / notice date" required>
        <Input type="date" value={form.resignation_date} onChange={set('resignation_date')} disabled={disabled} />
      </Field>
      <Field label="Last working day" required>
        <Input type="date" value={form.last_working_day} min={form.resignation_date} onChange={set('last_working_day')} disabled={disabled} />
      </Field>
      <Field label="Notice period (days)">
        <Input type="number" min="0" max="365" value={form.notice_period_days} onChange={set('notice_period_days')} disabled={disabled} />
      </Field>
      <Field label="Notice shortfall">
        <Select value={form.notice_action} onChange={set('notice_action')} disabled={disabled}>
          {NOTICE_ACTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      </Field>
      {form.encashment_divisor !== undefined && (
        <Field label="Leave encashment divisor" hint="Basic ÷ 26 or ÷ 30 per day">
          <Select value={String(form.encashment_divisor)} onChange={set('encashment_divisor')} disabled={disabled}>
            <option value="26">26 days</option>
            <option value="30">30 days</option>
          </Select>
        </Field>
      )}
      <Field label="Reason" className="sm:col-span-2">
        <Textarea value={form.reason ?? ''} onChange={set('reason')} disabled={disabled} rows={2} />
      </Field>
    </div>
  )
}

/** The "Exit & settlement" tab: exit details, the F&F worksheet and its actions. */
export default function ExitTab({ employee, exit }) {
  const qc = useQueryClient()
  const { can } = useRole()
  const s = exit.settlement ?? {}
  const editable = EDITABLE.includes(exit.status) && exit.can?.manage
  const [form, setForm] = useState(() => ({
    type: exit.type, resignation_date: exit.resignation_date, last_working_day: exit.last_working_day, reason: exit.reason ?? '',
    notice_period_days: exit.notice_period_days, notice_action: exit.notice_action, encashment_divisor: exit.encashment_divisor,
  }))
  const [rows, setRows] = useState(() => (s.lines ?? []).map((l) => ({ ...l })))
  const [confirm, setConfirm] = useState(null) // 'cancel' | 'paid' | 'reject'
  const [comments, setComments] = useState('')
  const [notice, setNotice] = useState(null)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const refresh = (res) => {
    const data = res?.data?.data
    if (data) setRows((data.settlement?.lines ?? []).map((l) => ({ ...l })))
    setNotice(res?.data?.message ?? null)
    qc.invalidateQueries({ queryKey: ['employee-exit', String(employee.id)] })
    qc.invalidateQueries({ queryKey: ['employee', String(employee.id)] })
  }
  const payload = () => ({
    ...form,
    notice_period_days: Number(form.notice_period_days) || 0,
    encashment_divisor: Number(form.encashment_divisor),
    lines: rows.map(({ key, label, side, amount, reason }) => ({ key, label, side, amount: Number(amount) || 0, reason })),
  })

  const save = useMutation({ mutationFn: () => exitApi.update(exit.id, payload()), onSuccess: refresh })
  const submit = useMutation({
    mutationFn: async () => { if (editable) await exitApi.update(exit.id, payload()); return exitApi.submit(exit.id) },
    onSuccess: refresh,
  })
  const approve = useMutation({ mutationFn: () => exitApi.approve(exit.id, { comments: comments || null }), onSuccess: refresh })
  const reject = useMutation({ mutationFn: () => exitApi.reject(exit.id, { comments }), onSuccess: (r) => { setConfirm(null); refresh(r) } })
  const cancel = useMutation({ mutationFn: () => exitApi.cancel(exit.id), onSuccess: (r) => { setConfirm(null); refresh(r) } })
  const paid = useMutation({ mutationFn: () => exitApi.markPaid(exit.id), onSuccess: (r) => { setConfirm(null); refresh(r) } })
  const error = save.error || submit.error || approve.error

  const shifted = !!s.shifted
  const finalNet = Number(s.final_salary?.net ?? 0)
  const totals = useMemo(() => {
    const sum = (side) => rows.reduce((t, r) => t + (r.side === side ? Number(r.amount) || 0 : 0), 0)
    const net = sum('earning') - sum('deduction')
    const absorb = shifted ? 0 : finalNet
    return { earnings: sum('earning'), deductions: sum('deduction'), net, recoverable: Math.max(0, -(absorb + net)) }
  }, [rows, shifted, finalNet])

  const updateRow = (i, patch) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const code = employee.employee_code ?? employee.id

  return (
    <div className="space-y-5">
      <Card padded={false}>
        <CardHeader title="Exit" subtitle={`Last working day ${dateLabel(exit.last_working_day)}${exit.login_disabled_at ? ' · login disabled' : ' · login active until then'}`}
          actions={<ExitStatusPill status={exit.status} />} />
        <div className="p-5">
        <ExitFields form={form} set={set} disabled={!editable} />
        {notice && <p role="status" className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
        {s.notes?.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs text-slate-500">{s.notes.map((n) => <li key={n}>• {n}</li>)}</ul>
        )}
        </div>
      </Card>

      <Card padded={false}>
        <CardHeader title="Full & final worksheet" subtitle={`Paid with ${s.posted?.month ?? s.pay_month_label ?? '—'} payroll · basic ${money(s.pay?.basic)} · gross ${money(s.pay?.gross)}`}
            actions={editable && (
              <Button size="sm" variant="secondary" icon={Plus}
                onClick={() => setRows((rs) => [...rs, { key: null, label: '', side: 'deduction', amount: 0, reason: '', manual: true, working: 'Entered by HR' }])}>
                Add line
              </Button>
            )} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-5 py-2">Line</th><th className="px-3 py-2">Working</th><th className="px-3 py-2 text-right">Amount (₹)</th><th className="px-3 py-2">Reason for change</th><th className="w-10" /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r, i) => (
                <WorksheetRow key={r.key ?? `new-${i}`} row={r} editable={editable}
                  onChange={(patch) => updateRow(i, patch)} onRemove={() => setRows((rs) => rs.filter((_, j) => j !== i))} />
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid gap-3 border-t border-slate-100 p-5 sm:grid-cols-4">
          <Total label="Earnings" value={totals.earnings} />
          <Total label="Deductions" value={totals.deductions} />
          <Total label="Net settlement" value={totals.net} strong />
          {totals.recoverable > 0
            ? <Total label="Recoverable from employee" value={totals.recoverable} tone="text-rose-700" />
            : <Total label={`Final salary (${s.final_salary?.month ?? 'last month'})`} value={s.final_salary?.net} hint="Paid by the regular payroll run" />}
        </div>
        {s.gratuity && (
          <p className="border-t border-slate-100 px-5 py-3 text-xs text-slate-500">
            <strong className="text-slate-700">Gratuity:</strong> {s.gratuity.eligible ? 'eligible' : 'not eligible'} · service {s.gratuity.service} · {s.gratuity.reason} {s.gratuity.eligible && s.gratuity.working}
          </p>
        )}
      </Card>

      {exit.timeline?.length > 0 && (
        <Card padded={false}>
          <CardHeader title="Approval" />
          <ol className="space-y-1.5 p-5 text-sm">
            {exit.timeline.map((t) => (
              <li key={t.step} className="flex flex-wrap items-center gap-2">
                <span className="text-slate-500">Step {t.step} · {t.waiting_for}</span>
                <StatusPill status={t.status} />
                {t.approver && <span className="text-slate-600">{t.approver}</span>}
                {t.comments && <span className="text-slate-500">“{t.comments}”</span>}
              </li>
            ))}
          </ol>
        </Card>
      )}

      <ErrorBanner message={errText(error)} />
      <div className="flex flex-wrap gap-2">
        {editable && <Button variant="secondary" icon={Save} loading={save.isPending} onClick={() => save.mutate()}>Save draft</Button>}
        {editable && <Button icon={Send} loading={submit.isPending} onClick={() => submit.mutate()}>Submit for approval</Button>}
        {exit.can?.approve && <>
          <Button icon={CheckCircle2} loading={approve.isPending} onClick={() => approve.mutate()}>Approve & add to payroll</Button>
          <Button variant="secondary" icon={XCircle} onClick={() => setConfirm('reject')}>Send back</Button>
        </>}
        {exit.can?.mark_paid && <Button variant="secondary" icon={Wallet} onClick={() => setConfirm('paid')}>Mark paid</Button>}
        <Button variant="secondary" icon={Download} onClick={() => downloadExitPdf(exitApi.statementPdf(exit.id), `FnF-${code}.pdf`)}>F&F statement</Button>
        <Button variant="secondary" icon={Download} onClick={() => downloadExitPdf(exitApi.letterPdf(exit.id, 'relieving'), `Relieving-${code}.pdf`)}>Relieving letter</Button>
        <Button variant="secondary" icon={Download} onClick={() => downloadExitPdf(exitApi.letterPdf(exit.id, 'experience'), `Experience-${code}.pdf`)}>Experience letter</Button>
        {can('exits.manage') && (editable || exit.status === 'pending') && (
          <Button variant="secondary" icon={Ban} onClick={() => setConfirm('cancel')} className="border-rose-200 text-rose-700 hover:bg-rose-50">Cancel exit</Button>
        )}
      </div>

      {confirm === 'cancel' && (
        <ConfirmDialog danger title="Cancel this exit?" message="The employee stays active and the leaving date is cleared."
          confirmLabel="Cancel exit" isPending={cancel.isPending} error={cancel.error}
          onConfirm={() => cancel.mutate()} onCancel={() => setConfirm(null)} />
      )}
      {confirm === 'paid' && (
        <ConfirmDialog title="Mark the settlement paid?" message="The exit closes, the employee is marked exited and their login is disabled."
          confirmLabel="Mark paid" isPending={paid.isPending} error={paid.error}
          onConfirm={() => paid.mutate()} onCancel={() => setConfirm(null)} />
      )}
      {confirm === 'reject' && (
        <ConfirmDialog danger title="Send the settlement back to HR?" message="HR can correct it and submit again."
          confirmLabel="Send back" isPending={reject.isPending} error={reject.error}
          onConfirm={() => reject.mutate()} onCancel={() => setConfirm(null)}>
          <Field label="Comments" required className="mt-3"><Textarea value={comments} onChange={(e) => setComments(e.target.value)} rows={2} /></Field>
        </ConfirmDialog>
      )}
    </div>
  )
}

function WorksheetRow({ row, editable, onChange, onRemove }) {
  const changed = !row.manual && row.computed != null && Math.abs((Number(row.amount) || 0) - Number(row.computed)) >= 0.01
  return (
    <tr className={row.side === 'deduction' ? 'bg-rose-50/30' : undefined}>
      <td className="px-5 py-2 align-top">
        {row.manual && editable ? (
          <div className="flex gap-2">
            <Select value={row.side} onChange={(e) => onChange({ side: e.target.value })}>
              <option value="earning">Earning</option>
              <option value="deduction">Recovery</option>
            </Select>
            <Input value={row.label} placeholder="e.g. Uniform not returned" onChange={(e) => onChange({ label: e.target.value })} aria-label="Line description" />
          </div>
        ) : (
          <>
            <span className="font-medium text-slate-800">{row.label}</span>
            <span className="ml-2 text-xs text-slate-400">{row.side === 'deduction' ? 'recovery' : 'earning'}</span>
          </>
        )}
      </td>
      <td className="px-3 py-2 align-top text-xs text-slate-500">{row.working}{changed && <> · computed {money(row.computed, { paise: true })}</>}</td>
      <td className="px-3 py-2 text-right align-top">
        {editable
          ? <Input type="number" min="0" step="0.01" value={row.amount} onChange={(e) => onChange({ amount: e.target.value })} className="ml-auto w-32 text-right" aria-label={`Amount for ${row.label || 'line'}`} />
          : <span className="tabular-nums">{money(row.amount, { paise: true })}</span>}
      </td>
      <td className="px-3 py-2 align-top">
        {editable && (changed || row.manual)
          ? <Input value={row.reason ?? ''} placeholder={changed ? 'Required' : 'Optional'} onChange={(e) => onChange({ reason: e.target.value })} aria-label="Reason" />
          : <span className="text-xs text-slate-500">{row.reason}</span>}
      </td>
      <td className="pr-3 align-top">
        {editable && row.manual && <IconButton icon={Trash2} label="Remove line" tone="danger" onClick={onRemove} />}
        {editable && changed && <IconButton icon={Undo2} label="Use computed amount" onClick={() => onChange({ amount: row.computed, reason: '' })} />}
      </td>
    </tr>
  )
}

function Total({ label, value, strong, tone, hint }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`tabular-nums ${strong ? 'text-lg font-bold text-slate-900' : 'font-semibold text-slate-800'} ${tone ?? ''}`}>{money(value, { paise: true })}</p>
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  )
}
