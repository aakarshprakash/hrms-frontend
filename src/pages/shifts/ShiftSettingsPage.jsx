import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, Clock, Check, Users, Search, ChevronDown, Info } from 'lucide-react'
import { shiftApi } from '@/lib/api/shifts'
import { branchApi } from '@/lib/api/departments'
import { employeeApi } from '@/lib/api/employees'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import { PageHeader, Card, Button, IconButton, Modal, Field, Input, Select, EmptyState, ErrorBanner, fieldClass } from '@/components/ui/kit'
import { clock12 } from '@/lib/format'

const hhmm = clock12
const pad = (n) => String(n).padStart(2, '0')

/** 12-hour time picker over an "HH:MM" (24h) value: hour, minute, AM/PM. */
function TimePicker12({ label, value, onChange }) {
  const [h24, m] = (value || '09:00').split(':').map(Number)
  const pm = h24 >= 12
  const h12 = h24 % 12 || 12
  const emit = (h, min, isPm) => onChange(`${pad((h % 12) + (isPm ? 12 : 0))}:${pad(min)}`)
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5)
  if (!minutes.includes(m)) minutes.push(m) // keep an existing odd minute like 9:07
  const sel = cn(fieldClass, 'w-auto px-2 tabular-nums')
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1.5">
      <select aria-label={`${label} hour`} className={sel} value={h12} onChange={(e) => emit(Number(e.target.value), m, pm)}>
        {Array.from({ length: 12 }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <span className="text-slate-400">:</span>
      <select aria-label={`${label} minute`} className={sel} value={m} onChange={(e) => emit(h12, Number(e.target.value), pm)}>
        {minutes.sort((a, b) => a - b).map((x) => <option key={x} value={x}>{pad(x)}</option>)}
      </select>
      <div className="ml-1 inline-flex rounded-lg border border-slate-300 bg-white p-0.5 shadow-sm">
        {['AM', 'PM'].map((p) => (
          <button key={p} type="button" aria-pressed={(p === 'PM') === pm} onClick={() => emit(h12, m, p === 'PM')}
            className={cn('rounded-md px-2.5 py-1 text-xs font-semibold', (p === 'PM') === pm ? 'bg-primary text-white' : 'text-slate-600 hover:bg-slate-50')}>
            {p}
          </button>
        ))}
      </div>
    </div>
  )
}

function workingHours(start, end, breakMin) {
  if (!start || !end) return null
  const [sh, sm] = start.split(':').map(Number)
  const [eh, em] = end.split(':').map(Number)
  let mins = (eh * 60 + em) - (sh * 60 + sm)
  if (mins < 0) mins += 24 * 60
  mins -= (breakMin ?? 0)
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m > 0 ? `${h}h ${m}m` : `${h}h`
}

const toHours = (min) => (min === null || min === undefined || min === '' ? '' : String(Math.round((min / 60) * 100) / 100))
const toMinutes = (h) => (h === '' || h === null ? null : Math.round(Number(h) * 60))

function ShiftModal({ initial, branches, activeBranchId, onSave, onClose, saving, error }) {
  const [f, setF] = useState({
    name: initial?.name ?? '',
    branch_id: initial?.branch_id ?? activeBranchId ?? (branches.length === 1 ? branches[0].id : ''),
    start_time: initial?.start_time?.slice(0, 5) ?? '09:00',
    end_time: initial?.end_time?.slice(0, 5) ?? '18:00',
    break_minutes: initial?.break_minutes ?? 30,
    grace_minutes: initial?.grace_minutes ?? 10,
    code: initial?.code ?? '',
    color: initial?.color ?? '#2a78d6',
    early_exit_grace_minutes: initial?.early_exit_grace_minutes ?? 0,
    half_day_hours: toHours(initial?.half_day_threshold_minutes),
    absent_hours: toHours(initial?.absent_threshold_minutes),
    ot_threshold_minutes: initial?.ot_threshold_minutes ?? '',
    punch_before_hours: toHours(initial?.punch_window_before_minutes ?? 180),
    punch_after_hours: toHours(initial?.punch_window_after_minutes ?? 360),
  })
  const [more, setMore] = useState(false)
  const set = (k) => (e) => setF((p) => ({ ...p, [k]: e?.target ? e.target.value : e }))
  const preview = workingHours(f.start_time, f.end_time, Number(f.break_minutes))
  const overnight = f.end_time <= f.start_time
  const showBranch = branches.length > 1 || !f.branch_id

  function submit(e) {
    e.preventDefault()
    if (!f.name.trim() || !f.branch_id) return
    onSave({
      name: f.name.trim(),
      branch_id: Number(f.branch_id),
      start_time: f.start_time,
      end_time: f.end_time,
      break_minutes: Number(f.break_minutes) || 0,
      grace_minutes: Number(f.grace_minutes) || 0,
      code: f.code || null,
      color: f.color || null,
      early_exit_grace_minutes: Number(f.early_exit_grace_minutes) || 0,
      half_day_threshold_minutes: toMinutes(f.half_day_hours),
      absent_threshold_minutes: toMinutes(f.absent_hours),
      ot_threshold_minutes: f.ot_threshold_minutes === '' ? null : Number(f.ot_threshold_minutes),
      punch_window_before_minutes: toMinutes(f.punch_before_hours) || 180,
      punch_window_after_minutes: toMinutes(f.punch_after_hours) || 360,
    })
  }

  return (
    <Modal size="lg" title={initial ? `Edit ${initial.name} shift` : 'New shift'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="shift-form" loading={saving}>{initial ? 'Save changes' : 'Create shift'}</Button></>}>
      <form id="shift-form" onSubmit={submit} className="space-y-5">
        <ErrorBanner error={error} />
        <div className={cn('grid gap-4', showBranch && 'sm:grid-cols-2')}>
          <Field label="Shift name" required><Input required autoFocus value={f.name} onChange={set('name')} placeholder="e.g. General, Morning, Night" /></Field>
          {showBranch && (
            <Field label="Branch" required>
              <Select required value={f.branch_id} onChange={set('branch_id')}>
                <option value="">Select branch</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Starts at"><TimePicker12 label="Starts at" value={f.start_time} onChange={set('start_time')} /></Field>
          <Field label="Ends at"><TimePicker12 label="Ends at" value={f.end_time} onChange={set('end_time')} /></Field>
        </div>

        {preview && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-blue-50 px-3 py-2 text-sm text-slate-700">
            <Clock size={14} className="text-blue-600" />
            <strong className="text-slate-900">{hhmm(f.start_time)} – {hhmm(f.end_time)}</strong>
            <span>· {preview} of work{Number(f.break_minutes) > 0 && ` after a ${f.break_minutes} min break`}</span>
            {overnight && <span className="text-amber-700">· ends the next day</span>}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Break (minutes)"><Input type="number" min={0} max={240} value={f.break_minutes} onChange={set('break_minutes')} /></Field>
          <Field label="Late after (minutes)" hint={`Coming in after ${hhmm(addMinutes(f.start_time, f.grace_minutes))} is marked late.`}>
            <Input type="number" min={0} max={120} value={f.grace_minutes} onChange={set('grace_minutes')} />
          </Field>
        </div>

        <div className="rounded-lg border border-slate-200">
          <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-medium text-slate-700">
            More settings <span className="flex items-center gap-1 text-xs font-normal text-slate-500">optional<ChevronDown size={14} className={cn('transition-transform', more && 'rotate-180')} /></span>
          </button>
          {more && (
            <div className="grid gap-4 border-t border-slate-200 p-4 sm:grid-cols-2">
              <Field label="Half day if worked less than (hours)" hint="Leave blank for half the shift."><Input type="number" min={0} step="0.5" value={f.half_day_hours} onChange={set('half_day_hours')} /></Field>
              <Field label="Absent if worked less than (hours)" hint="Leave blank to never mark absent this way."><Input type="number" min={0} step="0.5" value={f.absent_hours} onChange={set('absent_hours')} /></Field>
              <Field label="Overtime after extra (minutes)" hint="Leave blank to not track overtime."><Input type="number" min={0} value={f.ot_threshold_minutes} onChange={set('ot_threshold_minutes')} /></Field>
              <Field label="Can leave early by (minutes)" hint="Leaving this early isn’t flagged."><Input type="number" min={0} value={f.early_exit_grace_minutes} onChange={set('early_exit_grace_minutes')} /></Field>
              <Field label="Accept punches from (hours before start)"><Input type="number" min={0} step="0.5" value={f.punch_before_hours} onChange={set('punch_before_hours')} /></Field>
              <Field label="Accept punches until (hours after end)"><Input type="number" min={0} step="0.5" value={f.punch_after_hours} onChange={set('punch_after_hours')} /></Field>
              <Field label="Short code" hint="Shown on the roster, e.g. GEN"><Input value={f.code} maxLength={10} onChange={set('code')} /></Field>
              <Field label="Roster colour">
                <input type="color" value={f.color} onChange={set('color')} className="h-9 w-16 cursor-pointer rounded-lg border border-slate-300 bg-white shadow-sm" />
              </Field>
            </div>
          )}
        </div>
      </form>
    </Modal>
  )
}

function addMinutes(hm, min) {
  const [h, m] = hm.split(':').map(Number)
  const t = (h * 60 + m + (Number(min) || 0)) % 1440
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`
}

/** Work shifts per branch: timings, grace and the attendance rules they apply. */
export default function ShiftSettingsPage() {
  const qc = useQueryClient()
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const { canManageEmployees } = useRole()
  const [editing, setEditing] = useState(null) // null | 'new' | shift
  const [deleting, setDeleting] = useState(null)
  const [filterBranch, setFilterBranch] = useState('')
  const [assignShift, setAssignShift] = useState(null)

  const { data: branchesRaw } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchApi.list().then((r) => r.data?.data ?? r.data ?? []),
  })
  const branches = Array.isArray(branchesRaw) ? branchesRaw : (branchesRaw?.data ?? [])

  const { data, isLoading } = useQuery({
    queryKey: ['shifts', filterBranch],
    queryFn: () => shiftApi.list(filterBranch ? { branch_id: filterBranch } : {}).then((r) => r.data?.data ?? r.data ?? []),
  })
  const shifts = Array.isArray(data) ? data : []

  const done = () => { qc.invalidateQueries({ queryKey: ['shifts'] }); setEditing(null) }
  const createMut = useMutation({ mutationFn: (d) => shiftApi.create(d), onSuccess: done })
  const updateMut = useMutation({ mutationFn: ({ id, ...d }) => shiftApi.update(id, d), onSuccess: done })
  const deleteMut = useMutation({
    mutationFn: (id) => shiftApi.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['shifts'] }); setDeleting(null) },
  })

  return (
    <div>
      <PageHeader icon={Clock} title="Shifts" subtitle="Working hours, breaks and grace periods — assign a shift to people once it’s set up."
        actions={<>
          {branches.length > 1 && (
            <Select className="w-auto min-w-44" value={filterBranch} onChange={(e) => setFilterBranch(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          )}
          {canManageEmployees && <Button icon={Plus} onClick={() => setEditing('new')}>Add shift</Button>}
        </>} />

      {isLoading ? <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
        : shifts.length === 0 ? (
          <Card><EmptyState icon={Clock} title="No shifts yet" description="Add a shift, then assign people to it."
            action={canManageEmployees && <Button icon={Plus} onClick={() => setEditing('new')}>Add shift</Button>} /></Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {shifts.map((shift) => {
              const hrs = workingHours(shift.start_time, shift.end_time, shift.break_minutes)
              const color = shift.color || '#2a78d6'
              return (
                <Card key={shift.id} padded={false} className="flex flex-col overflow-hidden">
                  <div className="h-1" style={{ backgroundColor: color }} />
                  <div className="flex items-start gap-3 p-5 pb-4">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white" style={{ backgroundColor: color }}>
                      {(shift.code || shift.name?.[0] || '?').slice(0, 3).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-base font-semibold text-slate-900">{shift.name}</h3>
                      <p className="truncate text-xs text-slate-500">{shift.branch?.name ?? '—'}</p>
                    </div>
                    {canManageEmployees && (
                      <div className="flex gap-0.5">
                        <IconButton icon={Pencil} label="Edit" tone="primary" onClick={() => setEditing(shift)} />
                        <IconButton icon={Trash2} label="Delete" tone="danger" onClick={() => setDeleting(shift)} />
                      </div>
                    )}
                  </div>
                  <div className="px-5 pb-4">
                    <p className="text-xl font-semibold tabular-nums tracking-tight text-slate-900">{hhmm(shift.start_time)} – {hhmm(shift.end_time)}</p>
                    <p className="text-xs text-slate-500">{hrs ? `${hrs} working` : ''}{shift.break_minutes ? ` · ${shift.break_minutes}m break` : ''} · {shift.grace_minutes ?? 0}m grace</p>
                  </div>
                  {canManageEmployees && (
                    <div className="mt-auto border-t border-slate-100 px-5 py-3">
                      <Button variant="soft" size="sm" icon={Users} onClick={() => setAssignShift(shift)}>Assign people</Button>
                    </div>
                  )}
                </Card>
              )
            })}
          </div>
        )}

      <div className="mt-6 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-sm">
        <Info size={15} className="mt-0.5 shrink-0 text-blue-600" />
        <p>Rosters override the assigned shift for specific days. People without an assigned shift follow their branch’s default shift.</p>
      </div>

      {editing && (
        <ShiftModal
          initial={editing === 'new' ? null : editing}
          branches={branches}
          activeBranchId={activeBranchId}
          saving={createMut.isPending || updateMut.isPending}
          error={createMut.error || updateMut.error}
          onSave={(d) => (editing === 'new' ? createMut.mutate(d) : updateMut.mutate({ id: editing.id, ...d }))}
          onClose={() => { setEditing(null); createMut.reset(); updateMut.reset() }}
        />
      )}

      {deleting && (
        <Modal title="Delete shift" size="sm" onClose={() => { setDeleting(null); deleteMut.reset() }}
          footer={<>
            <Button variant="secondary" onClick={() => { setDeleting(null); deleteMut.reset() }}>Cancel</Button>
            <Button variant="danger" icon={Trash2} loading={deleteMut.isPending} onClick={() => deleteMut.mutate(deleting.id)}>Delete</Button>
          </>}>
          <ErrorBanner error={deleteMut.error} className="mb-3" />
          <p className="text-sm text-slate-600">Delete <strong className="text-slate-900">{deleting.name}</strong>? This can’t be undone.</p>
        </Modal>
      )}

      {assignShift && <AssignShiftModal shift={assignShift} branches={branches} onClose={() => setAssignShift(null)} />}
    </div>
  )
}

function AssignShiftModal({ shift, branches, onClose }) {
  const [branchId, setBranchId] = useState(shift.branch_id ?? '')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(new Set())
  const [effectiveFrom, setEffectiveFrom] = useState(new Date().toLocaleDateString('en-CA'))

  const { data: employees, isLoading } = useQuery({
    queryKey: ['employees', 'for-shift-assign', branchId],
    queryFn: () => employeeApi.list({ branch_id: branchId || undefined, status: 'active', per_page: 200, fields: 'lite' }).then((r) => r.data?.data ?? []),
    enabled: !!branchId,
  })
  const mutation = useMutation({
    mutationFn: () => shiftApi.assignBulk(shift.id, { employee_ids: [...selected], effective_from: effectiveFrom }),
  })

  const filtered = (employees ?? []).filter((emp) => {
    if (!search) return true
    const q = search.toLowerCase()
    return `${emp.first_name} ${emp.last_name}`.toLowerCase().includes(q) || emp.employee_code.toLowerCase().includes(q)
  })
  const toggle = (id) => setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const toggleAll = () => setSelected((prev) => (prev.size === filtered.length ? new Set() : new Set(filtered.map((e) => e.id))))

  if (mutation.isSuccess) {
    return (
      <Modal size="sm" title={`Assigned ${shift.name}`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
          <Check size={15} />{mutation.data?.data?.message ?? 'Shift assigned.'}
        </div>
      </Modal>
    )
  }

  return (
    <Modal title={`Assign ${shift.name}`} subtitle={`${hhmm(shift.start_time)} – ${hhmm(shift.end_time)}`} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button disabled={selected.size === 0} loading={mutation.isPending} onClick={() => mutation.mutate()}>
          Assign {selected.size || ''} {selected.size === 1 ? 'person' : 'people'}
        </Button>
      </>}>
      <div className="space-y-3">
        <ErrorBanner error={mutation.error} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Branch">
            <Select value={branchId} onChange={(e) => { setBranchId(e.target.value); setSelected(new Set()) }}>
              <option value="">Select branch</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
          <Field label="Effective from"><Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} /></Field>
        </div>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people" />
        </div>
        <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
          {!branchId ? <p className="py-8 text-center text-sm text-slate-500">Pick a branch to list its people.</p>
            : isLoading ? <div className="flex justify-center py-8"><Spinner className="h-6 w-6" /></div>
            : filtered.length === 0 ? <p className="py-8 text-center text-sm text-slate-500">No one found.</p>
            : (
              <ul className="divide-y divide-slate-100">
                <li>
                  <label className="flex cursor-pointer items-center gap-2.5 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                    <input type="checkbox" checked={selected.size === filtered.length} onChange={toggleAll} className="h-4 w-4 accent-blue-600" />
                    Select all ({filtered.length})
                  </label>
                </li>
                {filtered.map((emp) => (
                  <li key={emp.id}>
                    <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-slate-50">
                      <input type="checkbox" checked={selected.has(emp.id)} onChange={() => toggle(emp.id)} className="h-4 w-4 accent-blue-600" />
                      <span className="text-sm font-medium text-slate-800">{emp.first_name} {emp.last_name}</span>
                      <span className="text-xs text-slate-500">{emp.employee_code}</span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
        </div>
      </div>
    </Modal>
  )
}
