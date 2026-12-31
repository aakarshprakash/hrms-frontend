import { useMemo, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Download, IndianRupee, Save, Upload, Users } from 'lucide-react'
import { salaryApi, saveBlob } from '@/lib/api/payroll'
import { useAuthStore } from '@/store/authStore'
import { dateLabel, money, todayISO } from '@/lib/format'
import { salaryBreakdown, splitGross } from '@/lib/salary'
import { Spinner } from '@/components/ui/Spinner'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { PageHeader, Card, CardHeader, Button, Field, Input, Select, EmptyState, ErrorBanner, QueryError } from '@/components/ui/kit'

const SPLIT_CODES = ['BASIC', 'HRA', 'CONV', 'SPL']
const MIN_GROSS = 1000
const MAX_GROSS = 10000000
const BATCH = 50 // people per request, so a large branch stays inside the server's time limit

/** Everyone's monthly salary on one page: type the new amounts, save once. */
export default function StaffSalariesPage() {
  const branches = useAuthStore((s) => s.branches)
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const [branchId, setBranchId] = useState(String(activeBranchId ?? branches[0]?.id ?? ''))

  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['staff-salaries', branchId],
    queryFn: () => salaryApi.listStaff({ branch_id: branchId }).then((r) => r.data.data),
    enabled: !!branchId,
  })

  return (
    <div className="space-y-5">
      <PageHeader icon={IndianRupee} title="Staff Salaries" subtitle="Type the new monthly salaries, or upload them from Excel, then save once."
        actions={branches.length > 1 && (
          <Select className="w-auto" aria-label="Branch" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        )} />
      {data ? <SalaryGrid key={branchId} staff={data} branchId={branchId} />
        : error ? <QueryError title="Couldn’t load salaries" onRetry={refetch} retrying={isFetching} error={error} />
          : <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>}
    </div>
  )
}

/** Excel template out, filled-in sheet back. The upload only fills the boxes below; nothing is paid until Save. */
function SalaryFile({ branchId, onRead }) {
  const input = useRef(null)
  const template = useMutation({
    mutationFn: () => salaryApi.staffTemplate({ branch_id: branchId }),
    onSuccess: (r) => saveBlob(r.data, 'salaries-template.xlsx'),
  })
  const upload = useMutation({
    mutationFn: (file) => {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('branch_id', branchId)
      return salaryApi.readStaffFile(fd).then((r) => r.data.data)
    },
    onSuccess: (result) => onRead(result.rows),
  })
  const result = upload.data

  return (
    <div className="space-y-3 border-b border-slate-100 px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-slate-600">Have the salaries in Excel? Fill in the template and upload it, then check the amounts below and save.</p>
        <Button variant="secondary" size="sm" icon={Download} loading={template.isPending} onClick={() => template.mutate()}>Download template</Button>
        <Button variant="secondary" size="sm" icon={Upload} loading={upload.isPending} onClick={() => input.current.click()}>Upload Excel</Button>
        <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="Salary file"
          onChange={(e) => { const file = e.target.files[0]; e.target.value = ''; if (file) upload.mutate(file) }} />
      </div>
      <ErrorBanner error={template.error} message={template.error ? 'The template could not be downloaded. Please try again.' : undefined} />
      <ErrorBanner error={upload.error} />
      {result && (
        <div role="status" className="text-sm text-slate-700">
          <p><span className="font-semibold text-slate-900">{result.rows.length} {result.rows.length === 1 ? 'salary' : 'salaries'} filled in from the file.</span>{result.rows.length > 0 && ' Not saved yet: check them below, then save.'}</p>
          {result.skipped > 0 && (
            <>
              <p className="mt-1 text-rose-700">{result.skipped} {result.skipped === 1 ? 'row' : 'rows'} could not be used:</p>
              <ul className="mt-1 max-h-40 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-3 text-xs">{result.errors.map((e) => <li key={e.row}><span className="font-medium">Row {e.row}:</span> {e.message}</li>)}</ul>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function SalaryGrid({ staff, branchId }) {
  const qc = useQueryClient()
  const [split, setSplit] = useState({ effective_from: `${todayISO().slice(0, 8)}01`, basic_percent: 50, hra_percent: 40, conveyance: 1600 })
  const [typed, setTyped] = useState({})     // employee id => new monthly salary
  const [failed, setFailed] = useState({})   // employee id => why it was not saved
  const [search, setSearch] = useState('')
  const [show, setShow] = useState('all')
  const [confirming, setConfirming] = useState(false)

  const from = split.effective_from
  const rows = useMemo(() => staff.map((p) => {
    const { current, upcoming, summary } = salaryBreakdown(p.lines, from || todayISO())
    const replaced = [...current, ...upcoming]
    return {
      ...p,
      gross: summary.gross,
      missing: replaced.length === 0,
      extras: [...new Set(replaced.filter((l) => !SPLIT_CODES.includes(l.component?.code)).map((l) => l.component?.name))],
      later: upcoming.map((l) => l.effective_from).sort()[0],
    }
  }), [staff, from])

  const missing = rows.filter((r) => r.missing).length
  const term = search.trim().toLowerCase()
  const shown = rows.filter((r) => (show === 'all' || (show === 'typed' ? r.id in typed : r.missing)) && `${r.name} ${r.employee_code} ${r.department ?? ''}`.toLowerCase().includes(term))

  const problem = (gross) => (gross < MIN_GROSS ? `At least ${money(MIN_GROSS)}` : gross > MAX_GROSS ? `At most ${money(MAX_GROSS)}` : splitGross(gross, split).special < 0 ? 'Basic and HRA are more than the salary' : null)
  const filled = rows.filter((r) => typed[r.id])
  // A blank box would show one split here and get the server's default there.
  const incomplete = Object.values(split).some((v) => v === '')
  const invalid = incomplete || filled.some((r) => problem(Number(typed[r.id])))
  const replacing = filled.filter((r) => r.extras.length || r.later)
  const total = filled.reduce((n, r) => n + Number(typed[r.id]), 0)

  const save = useMutation({
    mutationFn: async () => {
      const lines = filled.map((r) => ({ employee_id: r.id, monthly_gross: Number(typed[r.id]) }))
      const result = { saved: 0, failed: 0 }
      setFailed({})
      for (let i = 0; i < lines.length; i += BATCH) {
        const { data } = (await salaryApi.saveStaff({ ...split, lines: lines.slice(i, i + BATCH) })).data
        result.saved += data.saved.length
        result.failed += data.failed.length
        // Saved rows are cleared as we go; the rest keep what was typed, with the reason.
        setTyped((t) => Object.fromEntries(Object.entries(t).filter(([id]) => !data.saved.includes(Number(id)))))
        setFailed((f) => ({ ...f, ...Object.fromEntries(data.failed.map((x) => [x.employee_id, x.message])) }))
      }
      return result
    },
    onSettled: () => {
      setConfirming(false)
      setShow('all')
      qc.invalidateQueries({ queryKey: ['staff-salaries'] })
      qc.invalidateQueries({ queryKey: ['salary-structures'] })
    },
  })

  if (!staff.length) return <Card><EmptyState icon={Users} title="No active staff in this branch" /></Card>

  const fillFrom = (lines) => {
    setTyped((t) => ({ ...t, ...Object.fromEntries(lines.map((l) => [l.employee_id, String(l.monthly_gross)])) }))
    setFailed({})
    if (lines.length) { setSearch(''); setShow('typed') }
  }

  const option = (key, label, props) => (
    <Field label={label} required={key === 'effective_from'} htmlFor={`split-${key}`}>
      <Input id={`split-${key}`} value={split[key]} onChange={(e) => setSplit((s) => ({ ...s, [key]: e.target.value }))} {...props} />
    </Field>
  )

  return (
    <Card padded={false}>
      <SalaryFile branchId={branchId} onRead={fillFrom} />
      <div className="grid gap-4 border-b border-slate-100 px-5 py-4 sm:grid-cols-2 lg:grid-cols-4">
        {option('effective_from', 'New salaries start from', { type: 'date' })}
        {option('basic_percent', 'Basic (% of salary)', { type: 'number', min: 10, max: 100 })}
        {option('hra_percent', 'HRA (% of basic)', { type: 'number', min: 0, max: 100 })}
        {option('conveyance', 'Conveyance (₹)', { type: 'number', min: 0 })}
      </div>
      <CardHeader icon={Users} title={`${rows.length} staff`} subtitle={missing ? `${missing} without a salary` : 'Everyone has a salary'} className="flex-wrap"
        actions={(
          <div className="flex flex-wrap gap-2">
            <Input className="w-56" aria-label="Search staff" placeholder="Name, code, department" value={search} onChange={(e) => setSearch(e.target.value)} />
            <Select className="w-auto" aria-label="Show" value={show} onChange={(e) => setShow(e.target.value)}>
              <option value="all">Everyone</option>
              <option value="missing">No salary yet</option>
              <option value="typed">With a new salary</option>
            </Select>
          </div>
        )} />
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/80 text-left text-xs font-semibold text-slate-500">
              <th className="px-5 py-2.5">Employee</th><th className="px-3 py-2.5 text-right">Salary now</th>
              <th className="px-3 py-2.5">New monthly salary</th><th className="w-1/2 min-w-64 px-3 py-2.5">Split</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((r) => {
              const gross = Number(typed[r.id]) || 0
              const s = splitGross(gross, split)
              const wrong = failed[r.id] ?? (typed[r.id] ? problem(gross) : null)
              return (
                <tr key={r.id} className="align-top">
                  <td className="px-5 py-2.5">
                    <Link to={`/employees/${r.id}/salary`} className="font-medium text-slate-900 hover:text-blue-600 hover:underline">{r.name}</Link>
                    <p className="text-xs text-slate-500">{[r.employee_code, r.department].filter(Boolean).join(', ')}</p>
                  </td>
                  <td className="px-3 py-2.5 text-right">{r.gross ? money(r.gross) : <span className="text-amber-700">None</span>}</td>
                  <td className="px-3 py-2">
                    {r.editable
                      ? <Input className="w-36" type="number" min={MIN_GROSS} step="0.01" value={typed[r.id] ?? ''} aria-label={`New monthly salary for ${r.name}`} aria-invalid={!!wrong}
                          onWheel={(e) => e.currentTarget.blur() /* scrolling must not change an amount */}
                          onChange={(e) => { setTyped((t) => ({ ...t, [r.id]: e.target.value })); setFailed((f) => ({ ...f, [r.id]: undefined })) }} />
                      : <p className="py-1 text-xs text-slate-500">Someone else must set your salary.</p>}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-600">
                    {wrong ? <p className="text-rose-700">{wrong}</p>
                      : gross > 0 && <p>Basic {money(s.basic)}, HRA {money(s.hra)}, Conveyance {money(s.conveyance)}, Special {money(s.special)}</p>}
                    {r.extras.length > 0 && <p className="text-amber-700">Also has {r.extras.join(', ')}. A new salary here ends it.</p>}
                    {r.later && <p className="text-amber-700">Has a change from {dateLabel(r.later)}. A new salary here replaces it.</p>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!shown.length && <EmptyState title="Nobody matches" />}
      </div>
      <div className="sticky bottom-0 space-y-2 rounded-b-xl border-t border-slate-200 bg-white px-5 py-3">
        <ErrorBanner error={save.error} />
        {incomplete && <p className="text-sm text-rose-700">Fill in the start date, Basic, HRA and Conveyance (0 if there is none).</p>}
        {save.isSuccess && <p role="status" className="text-sm text-slate-700">{save.data.saved} saved.{save.data.failed > 0 && <span className="text-rose-700"> {save.data.failed} not saved; the reason is next to each name.</span>}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">{filled.length} to save, <span className="font-semibold text-slate-900">{money(total)}</span> a month in all</p>
          <Button icon={Save} disabled={!filled.length || invalid} loading={save.isPending} onClick={() => (replacing.length ? setConfirming(true) : save.mutate())}>Save salaries</Button>
        </div>
      </div>
      {confirming && (
        <ConfirmDialog title="Replace existing pay lines?" confirmLabel="Save salaries" isPending={save.isPending}
          message={`${replacing.map((r) => r.name).join(', ')}: other pay lines or later changes end on this date and only the new salary is paid. To keep them, cancel and use the person’s own salary page.`}
          onConfirm={() => save.mutate()} onCancel={() => setConfirming(false)} />
      )}
    </Card>
  )
}
