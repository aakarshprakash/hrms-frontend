import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Fingerprint, Search, ClipboardCheck, ChevronDown, Clock3, ScrollText, Check } from 'lucide-react'
import { attendanceApi } from '@/lib/api/attendance'
import { branchApi, departmentApi } from '@/lib/api/departments'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import { dateLabel, timeLabel } from '@/lib/format'
import { STATUS } from '@/lib/chart'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { PageHeader, Card, Button, IconButton, Input, Select, Field, Modal, Table, StatusPill, EmptyState, ErrorBanner, Avatar, QueryError } from '@/components/ui/kit'
import SinglePunchBadge from '@/components/attendance/SinglePunchBadge'

const STATUSES = {
  present: { label: 'Present', color: STATUS.present },
  late: { label: 'Late', color: STATUS.late },
  half_day: { label: 'Half day', color: STATUS.half_day },
  absent: { label: 'Absent', color: STATUS.absent },
  on_leave: { label: 'On leave', color: STATUS.on_leave },
  weekly_off: { label: 'Weekly off', color: STATUS.weekly_off },
  holiday: { label: 'Holiday', color: STATUS.holiday },
}
const BUCKETS = { ...STATUSES, unmarked: { label: 'Not marked', color: STATUS.unmarked } }
// Quick marks that cut pay (loss of pay) ask first; the rest apply at once.
const LOP_STATUSES = { absent: 'Absent days are loss of pay in this month’s payroll.', half_day: 'Half a day is loss of pay in this month’s payroll.' }
const MENU_HEIGHT = 248
const ORDER = ['present', 'late', 'half_day', 'absent', 'on_leave', 'weekly_off', 'holiday', 'unmarked']

const SOURCES = { manual: 'manual', api: 'device', web: 'web', mobile: 'mobile', kiosk: 'kiosk', regularization: 'corrected' }

const localToday = () => new Date().toLocaleDateString('en-CA')
function shiftDate(iso, delta) {
  const d = new Date(iso + 'T00:00:00')
  d.setDate(d.getDate() + delta)
  return d.toLocaleDateString('en-CA')
}
function bucket(row) {
  if (row.on_approved_leave) return 'on_leave'
  const s = row.attendance?.status
  return s && BUCKETS[s] ? s : 'unmarked'
}

/** A day's attendance for a branch: who's in, late, out -- and corrections. */
export default function TeamAttendancePage() {
  const qc = useQueryClient()
  const { can } = useRole()
  const canMark = can('attendance.manage')
  const activeBranchId = useAuthStore((s) => s.activeBranchId)

  const [date, setDate] = useState(localToday)
  const [filterBranch, setFilterBranch] = useState(activeBranchId ?? '')
  const [filterDept, setFilterDept] = useState('')
  const [statusFilter, setStatusFilter] = useState(null)
  const [search, setSearch] = useState('')
  const [editRow, setEditRow] = useState(null)
  const [menu, setMenu] = useState(null) // { row, top|bottom, right }: fixed position so the table's scroll box can't clip it
  const [pendingMark, setPendingMark] = useState(null) // { row, payload } waiting for an LOP confirmation

  const { data: branches = [] } = useQuery({ queryKey: ['branches'], queryFn: () => branchApi.list().then((r) => r.data?.data ?? []) })
  const { data: departments = [] } = useQuery({
    queryKey: ['departments', filterBranch],
    queryFn: () => departmentApi.list({ branch_id: filterBranch || undefined }).then((r) => r.data?.data ?? r.data ?? []),
  })
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['attendance-day', date, filterBranch, filterDept],
    queryFn: () => attendanceApi.daySummary({ date, branch_id: filterBranch || undefined, department_id: filterDept || undefined }).then((r) => r.data?.data),
    placeholderData: (prev) => prev,
  })

  const mark = useMutation({
    mutationFn: (payload) => attendanceApi.manualUpsert(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['attendance-day'] })
      qc.invalidateQueries({ queryKey: ['attendance'] })
      setEditRow(null)
      setPendingMark(null)
    },
  })

  useEffect(() => {
    if (!menu) return undefined
    const close = () => setMenu(null)
    const onKey = (e) => { if (e.key === 'Escape') close() }
    window.addEventListener('scroll', close, true)
    window.addEventListener('resize', close)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', close, true)
      window.removeEventListener('resize', close)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

  const openMenu = (r, e) => {
    if (menu?.row.employee.id === r.employee.id) return setMenu(null)
    const rect = e.currentTarget.getBoundingClientRect()
    const up = window.innerHeight - rect.bottom < MENU_HEIGHT
    setMenu({ row: r, right: window.innerWidth - rect.right, ...(up ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }) })
  }
  const chooseStatus = (r, status) => {
    setMenu(null)
    const payload = { employee_id: r.employee.id, date, status }
    if (LOP_STATUSES[status] && r.attendance?.status !== status) setPendingMark({ row: r, payload })
    else mark.mutate(payload)
  }

  const rows = useMemo(() => data?.rows ?? [], [data])
  const isToday = date === localToday()
  const summary = useMemo(() => {
    const s = Object.fromEntries(ORDER.map((k) => [k, 0]))
    rows.forEach((r) => { s[bucket(r)]++ })
    return s
  }, [rows])
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) => (!statusFilter || bucket(r) === statusFilter)
      && (!q || `${r.employee.name} ${r.employee.employee_code}`.toLowerCase().includes(q)))
  }, [rows, statusFilter, search])

  const dayTitle = dateLabel(new Date(date + 'T00:00:00'), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div>
      <PageHeader icon={ClipboardCheck} title="Team attendance" subtitle={`${dayTitle}${isToday ? ' · today' : ''}`}
        actions={<>
          {can('attendance.view', 'attendance.manage') && <Link to="/attendance/punches"><Button variant="secondary" icon={ScrollText}>Punch log</Button></Link>}
          {can('settings.manage') && <Link to="/settings/biometric"><Button variant="secondary" icon={Fingerprint}>Devices</Button></Link>}
        </>} />

      <Card padded={false}>
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 p-3">
          <div className="flex h-9 items-center rounded-lg border border-slate-200 bg-white shadow-sm">
            <button onClick={() => setDate((d) => shiftDate(d, -1))} className="flex h-full items-center rounded-l-lg px-2 text-slate-500 hover:bg-slate-50" aria-label="Previous day"><ChevronLeft size={16} /></button>
            <input type="date" aria-label="Date" value={date} max={localToday()} onChange={(e) => e.target.value && setDate(e.target.value)}
              className="h-full border-x border-slate-200 bg-transparent px-2 text-sm text-slate-900 outline-none" />
            <button onClick={() => setDate((d) => shiftDate(d, 1))} disabled={isToday} className="flex h-full items-center rounded-r-lg px-2 text-slate-500 hover:bg-slate-50 disabled:opacity-30" aria-label="Next day"><ChevronRight size={16} /></button>
          </div>
          {!isToday && <Button variant="ghost" size="sm" onClick={() => setDate(localToday())}>Today</Button>}
          {branches.length > 1 && (
            <Select aria-label="Branch" className="w-auto min-w-44" value={filterBranch} onChange={(e) => { setFilterBranch(e.target.value); setFilterDept('') }}>
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          )}
          <Select aria-label="Department" className="w-auto min-w-40" value={filterDept} onChange={(e) => setFilterDept(e.target.value)}>
            <option value="">All departments</option>
            {(Array.isArray(departments) ? departments : []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          <div className="relative min-w-52 flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input className="pl-9" placeholder="Search by name or code" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {/* Distribution + filters */}
        <div className="border-b border-slate-100 px-4 py-3">
          <div className="flex h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
            {ORDER.map((k) => summary[k] > 0 && (
              <div key={k} style={{ width: `${(summary[k] / Math.max(rows.length, 1)) * 100}%`, backgroundColor: BUCKETS[k].color }} title={`${BUCKETS[k].label}: ${summary[k]}`} />
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <FilterChip active={!statusFilter} onClick={() => setStatusFilter(null)} label="Everyone" count={rows.length} />
            {ORDER.filter((k) => summary[k] > 0 || ['present', 'absent', 'unmarked'].includes(k)).map((k) => (
              <FilterChip key={k} active={statusFilter === k} onClick={() => setStatusFilter(statusFilter === k ? null : k)}
                label={BUCKETS[k].label} count={summary[k]} color={BUCKETS[k].color} />
            ))}
          </div>
        </div>

        {/* Quick marks from the row menu fail here (e.g. 422: month locked by finalized payroll); the times modal shows its own. */}
        <ErrorBanner error={editRow || pendingMark ? null : mark.error} className="m-3" />
        {isLoading ? <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div> : error && !data ? (
          <QueryError title="Couldn’t load attendance for this day" onRetry={refetch} retrying={isFetching} error={error} />
        ) : (
          <Table rows={visible.map((r) => ({ ...r, id: r.employee.id }))}
            empty={<EmptyState title={rows.length ? 'No one matches this filter' : 'No active employees here'} />}
            columns={[
              { key: 'employee', label: 'Employee', render: (r) => (
                <div className="flex items-center gap-3">
                  <Avatar name={r.employee.name} src={r.employee.avatar_url} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{r.employee.name}</p>
                    <p className="truncate text-xs text-slate-500">{r.employee.employee_code}{r.employee.designation ? ` · ${r.employee.designation}` : ''}</p>
                  </div>
                </div>
              ) },
              { key: 'department', label: 'Department', render: (r) => r.employee.department ?? '—' },
              { key: 'in', label: 'In', render: (r) => <span className="tabular-nums">{timeLabel(r.attendance?.check_in)}</span> },
              { key: 'out', label: 'Out', render: (r) => <span className="tabular-nums">{timeLabel(r.attendance?.check_out)}</span> },
              { key: 'status', label: 'Status', render: (r) => {
                const b = bucket(r)
                const att = r.attendance
                return (
                  <div className="flex items-center gap-2">
                    <StatusPill status={b === 'unmarked' ? 'draft' : b} label={BUCKETS[b].label} />
                    <SinglePunchBadge record={att} />
                    {att?.late_by_minutes > 0 && <span className="text-xs font-medium text-amber-600">+{att.late_by_minutes}m</span>}
                    {att?.source && SOURCES[att.source] && <span className="text-xs text-slate-500">{SOURCES[att.source]}</span>}
                  </div>
                )
              } },
              ...(canMark ? [{ key: 'actions', label: '', align: 'right', render: (r) => (
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="secondary" disabled={r.on_approved_leave || mark.isPending}
                    aria-haspopup="menu" aria-expanded={menu?.row.employee.id === r.employee.id} onClick={(e) => openMenu(r, e)}>
                    Mark <ChevronDown size={13} />
                  </Button>
                  <IconButton icon={Clock3} label="Set times" disabled={r.on_approved_leave} onClick={() => setEditRow(r)} />
                </div>
              ) }] : []),
            ]} />
        )}
      </Card>

      {menu && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setMenu(null)} />
          <div role="menu" aria-label={`Mark ${menu.row.employee.name}`} style={{ top: menu.top, bottom: menu.bottom, right: menu.right }}
            className="fixed z-30 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-left shadow-lg">
            {Object.entries(STATUSES).map(([status, m], i) => (
              <button key={status} type="button" role="menuitem" autoFocus={i === 0} onClick={() => chooseStatus(menu.row, status)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 focus:bg-slate-50 focus:outline-none">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.color }} />
                <span className="flex-1">{m.label}</span>
                {menu.row.attendance?.status === status && <Check size={14} className="text-blue-600" />}
              </button>
            ))}
          </div>
        </>
      )}
      {pendingMark && (
        <ConfirmDialog danger title={`Mark ${pendingMark.row.employee.name} ${STATUSES[pendingMark.payload.status].label.toLowerCase()}?`}
          message={`${dayTitle}. ${LOP_STATUSES[pendingMark.payload.status]}`} confirmLabel={`Mark ${STATUSES[pendingMark.payload.status].label.toLowerCase()}`}
          isPending={mark.isPending} error={mark.error} onConfirm={() => mark.mutate(pendingMark.payload)}
          onCancel={() => { setPendingMark(null); mark.reset() }} />
      )}
      {editRow && <TimesModal row={editRow} date={date} onClose={() => setEditRow(null)} onSave={(p) => mark.mutate(p)} saving={mark.isPending} error={mark.error} />}
    </div>
  )
}

function FilterChip({ active, onClick, label, count, color }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cn('inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors',
        active ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300')}>
      {color && <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />}
      {label}
      <span className={cn('tabular-nums', active ? 'text-blue-100' : 'text-slate-500')}>{count}</span>
    </button>
  )
}

function TimesModal({ row, date, onClose, onSave, saving, error }) {
  const att = row.attendance
  const toTime = (v) => (v ? new Date(v).toTimeString().slice(0, 5) : '')
  const [status, setStatus] = useState(att?.status ?? 'present')
  const [checkIn, setCheckIn] = useState(toTime(att?.check_in))
  const [checkOut, setCheckOut] = useState(toTime(att?.check_out))

  return (
    <Modal size="sm" title={row.employee.name} subtitle={dateLabel(new Date(date + 'T00:00:00'), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={saving} onClick={() => onSave({ employee_id: row.employee.id, date, status, check_in: checkIn || undefined, check_out: checkOut || undefined })}>Save</Button></>}>
      <div className="space-y-4">
        <ErrorBanner error={error} />
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            {Object.entries(STATUSES).map(([s, m]) => <option key={s} value={s}>{m.label}</option>)}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Check in"><Input type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></Field>
          <Field label="Check out"><Input type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></Field>
        </div>
        <p className="text-xs text-slate-500">Manual entries are kept as they are — reprocessing never overwrites them.</p>
      </div>
    </Modal>
  )
}
