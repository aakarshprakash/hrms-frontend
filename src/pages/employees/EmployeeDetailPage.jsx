import { useState, useRef } from 'react'
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, Pencil, UserX, Upload, FileText, X, Camera,
  Mail, Phone, Landmark, PhoneCall, User, Briefcase,
  Building2, CalendarDays, Wallet, FolderOpen, Clock, StickyNote,
  Users as UsersIcon, KeyRound, UserPlus, Hash,
} from 'lucide-react'
import { employeeApi, openEmployeeDocument } from '@/lib/api/employees'
import { attendanceApi } from '@/lib/api/attendance'
import { leaveApi } from '@/lib/api/leaves'
import { MyDetailsModal } from '@/components/employees/MyDetailsModal'
import ResetPasswordModal from '@/components/users/ResetPasswordModal'
import { SetPunchPinModal } from '@/components/attendance/PunchPin'
import { payrollApi, salaryApi, openPayslipPdf } from '@/lib/api/payroll'
import { shiftApi } from '@/lib/api/shifts'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { Spinner } from '@/components/ui/Spinner'
import { cn } from '@/lib/utils'
import { Select, Button, IconButton, Card, CardHeader, Modal, Field, Input, Tabs, Table, StatusPill, EmptyState, ErrorBanner, Avatar } from '@/components/ui/kit'
import { buttonClass } from '@/components/ui/buttonStyles'
import { money, dateLabel, timeLabel, monthLabel, todayISO, clock12 } from '@/lib/format'
import { salaryBreakdown } from '@/lib/salary'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import ExitTab, { InitiateExitModal, ExitStatusPill } from '@/components/employees/ExitTab'
import { exitApi } from '@/lib/api/exits'

const BASE_TABS = [
  { key: 'overview', label: 'Overview', icon: User },
  { key: 'documents', label: 'Documents', icon: FolderOpen },
  { key: 'attendance', label: 'Attendance', icon: Clock },
  { key: 'leave', label: 'Leave', icon: CalendarDays },
]

function fmtDate(d) {
  if (!d) return null
  const date = new Date(d)
  return Number.isNaN(date.getTime()) ? d : dateLabel(date)
}

const fmtTime = timeLabel

export default function EmployeeDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const currentUser = useAuthStore((s) => s.user)
  const { canManageEmployees, can, hasFeature } = useRole()
  const [activeTab, setActiveTab] = useState('overview')
  const [uploading, setUploading] = useState(false)
  const [shiftModalOpen, setShiftModalOpen] = useState(false)
  const [editingMine, setEditingMine] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [settingPin, setSettingPin] = useState(false)
  const [now] = useState(() => Date.now()) // for tenure; fixed per visit
  const [fileError, setFileError] = useState(null)
  const [deletingDoc, setDeletingDoc] = useState(null)
  const [confirmTerminate, setConfirmTerminate] = useState(false)
  const [initiatingExit, setInitiatingExit] = useState(false)
  const avatarInputRef = useRef(null)

  const { data: emp, isLoading, error: loadError, refetch: refetchEmp, isFetching: fetchingEmp } = useQuery({
    queryKey: ['employee', id],
    queryFn: () => employeeApi.get(id).then((r) => r.data.data),
  })

  const { data: shiftAssignment } = useQuery({
    queryKey: ['employee-shift', id],
    queryFn: () => shiftApi.employeeAssignments(id).then((r) => r.data?.data?.current ?? null),
  })

  const { data: docsData, refetch: refetchDocs } = useQuery({
    queryKey: ['employee-docs', id],
    queryFn: () => employeeApi.listDocuments(id).then((r) => r.data?.data ?? r.data ?? []),
    enabled: activeTab === 'documents',
  })

  const { data: attendanceData, isLoading: loadingAttendance } = useQuery({
    queryKey: ['employee-attendance', id],
    queryFn: () => attendanceApi.list({ employee_id: id, per_page: 30 }).then((r) => r.data),
    enabled: activeTab === 'attendance',
  })

  const { data: leaveData, isLoading: loadingLeave } = useQuery({
    queryKey: ['employee-leaves', id],
    queryFn: () => leaveApi.list({ employee_id: id }).then((r) => r.data),
    enabled: activeTab === 'leave',
  })

  const { data: payslipData, isLoading: loadingPayroll } = useQuery({
    queryKey: ['employee-payslips', id],
    queryFn: () => payrollApi.listPayslips({ employee_id: id }).then((r) => r.data),
    enabled: activeTab === 'payroll',
  })

  const { data: salaryData, isLoading: loadingSalary } = useQuery({
    queryKey: ['employee-salary-structure', id],
    queryFn: () => salaryApi.listStructures({ employee_id: id }).then((r) => r.data?.data ?? []),
    enabled: activeTab === 'payroll',
  })
  // Same maths as the Salary structure page: current lines only, % components resolved to rupees.
  const salary = salaryBreakdown(salaryData ?? [])

  // Exit & F&F lives on this screen (no separate module).
  const canExits = can('exits.manage', 'exits.approve')
  const { data: exitRecord } = useQuery({
    queryKey: ['employee-exit', id],
    queryFn: () => exitApi.forEmployee(id).then((r) => r.data.data),
    enabled: canExits,
  })

  const terminateMutation = useMutation({
    mutationFn: () => employeeApi.terminate(id),
    onSuccess: () => navigate('/employees'),
  })

  const errorText = (err, fallback) => err?.response?.data?.message ?? fallback

  async function handleAvatarUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('avatar', file)
    setFileError(null)
    try {
      await employeeApi.uploadAvatar(id, fd)
      qc.invalidateQueries({ queryKey: ['employee', id] })
      qc.invalidateQueries({ queryKey: ['employees'] })
    } catch (err) {
      setFileError(errorText(err, 'The photo could not be uploaded. Use a JPG or PNG under the size limit and try again.'))
    } finally {
      e.target.value = ''
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const fd = new FormData()
    fd.append('file', file)
    fd.append('type', 'general')
    setUploading(true)
    setFileError(null)
    try {
      await employeeApi.uploadDocument(id, fd)
      refetchDocs()
    } catch (err) {
      setFileError(errorText(err, `“${file.name}” could not be uploaded. Check the file type and size, then try again.`))
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const deleteDoc = useMutation({
    mutationFn: (mediaId) => employeeApi.deleteDocument(id, mediaId),
    onSuccess: () => { setDeletingDoc(null); refetchDocs() },
  })

  if (isLoading) return <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div>
  if (!emp && loadError && loadError.response?.status !== 404) return (
    <div className="flex flex-col items-center gap-3 py-20 text-center">
      <p role="alert" className="text-sm text-slate-600">{errorText(loadError, 'This profile could not be loaded. Check your connection and try again.')}</p>
      <Button variant="secondary" onClick={() => refetchEmp()} disabled={fetchingEmp}>
        {fetchingEmp ? 'Retrying…' : 'Retry'}
      </Button>
    </div>
  )
  if (!emp) return <p className="py-20 text-center text-slate-500">Employee not found.</p>

  const tenure = emp.date_of_joining
    ? Math.floor((now - new Date(emp.date_of_joining).getTime()) / (365.25 * 24 * 3600 * 1000) * 10) / 10
    : null

  // Salary is sensitive: branch admin/HR/super admin can see it for anyone in
  // their branch, and an employee can always see their own — but a manager
  // or coworker viewing someone else's profile should not.
  const canManageSalary = can('payroll.manage')
  const canViewSalary = canManageSalary || can('payroll.view') || currentUser?.employee_id === emp.id

  const TABS = [
    ...(canViewSalary && hasFeature('payroll') ? [...BASE_TABS, { key: 'payroll', label: 'Payroll', icon: Wallet }] : BASE_TABS),
    ...(exitRecord ? [{ key: 'exit', label: 'Exit & settlement', icon: UserX }] : []),
  ]

  return (
    <div className="mx-auto max-w-7xl">
      {fileError && (
        <div role="alert" className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <span>{fileError}</span>
          <IconButton icon={X} label="Dismiss" tone="danger" className="-my-1.5" onClick={() => setFileError(null)} />
        </div>
      )}
      {/* Breadcrumb bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {/* The list passes its filters along so this returns to the same view. */}
        <Button variant="ghost" icon={ArrowLeft} onClick={() => navigate(`/employees${location.state?.listSearch ? `?${location.state.listSearch}` : ''}`)}>
          All Employees
        </Button>
        {!canManageEmployees && currentUser?.employee_id === emp.id && (
          <Button icon={Pencil} onClick={() => setEditingMine(true)}>Update my details</Button>
        )}
        {(canManageEmployees || can('attendance.manage') || (can('users.manage') && emp.status !== 'terminated' && currentUser?.employee_id !== emp.id)) && (
          <div className="flex flex-wrap gap-2">
            {can('users.manage') && emp.status !== 'terminated' && currentUser?.employee_id !== emp.id && (
              <Button variant="secondary" icon={emp.user_id ? KeyRound : UserPlus} onClick={() => setResetting(true)}>
                {emp.user_id ? 'Reset password' : 'Create login'}
              </Button>
            )}
            {can('attendance.manage', 'employees.manage') && emp.status !== 'terminated' && (
              <Button variant="secondary" icon={Hash} onClick={() => setSettingPin(true)}>Punch PIN</Button>
            )}
            {canManageEmployees && (
            <Link
              to={`/employees/${emp.id}/edit`}
              className={buttonClass()}
            >
              <Pencil size={16} aria-hidden="true" /> Edit profile
            </Link>
            )}
            {can('exits.manage') && emp.status !== 'terminated' && !exitRecord && (
              <Button variant="secondary" icon={UserX} onClick={() => setInitiatingExit(true)}
                className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800">
                Initiate exit
              </Button>
            )}
            {/* Legacy immediate termination, only for roles that can't run the exit flow. */}
            {canManageEmployees && !can('exits.manage') && emp.status !== 'terminated' && (
              <Button variant="secondary" icon={UserX} disabled={terminateMutation.isPending} onClick={() => setConfirmTerminate(true)}
                className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800">
                Terminate
              </Button>
            )}
          </div>
        )}
      </div>

      {editingMine && <MyDetailsModal employee={emp} onClose={() => setEditingMine(false)} />}
      {settingPin && (
        <SetPunchPinModal employee={{ id: emp.id, name: `${emp.first_name} ${emp.last_name ?? ''}`.trim(), employee_code: emp.employee_code }}
          onClose={() => setSettingPin(false)} />
      )}
      {resetting && (
        <ResetPasswordModal
          target={{ kind: 'employee', id: emp.id, name: `${emp.first_name} ${emp.last_name ?? ''}`.trim(), email: emp.email, hasLogin: !!emp.user_id }}
          onClose={() => setResetting(false)} />
      )}

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        {/* ══ Left: profile sidebar ══════════════════════ */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          {/* Identity card */}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="h-20 bg-brand-navy" />
            <div className="px-5 pb-5">
              <div className="relative -mt-10 mb-3 inline-block">
                {emp.avatar_url ? (
                  <img src={emp.avatar_url} alt={emp.full_name}
                    className="h-20 w-20 rounded-xl border-4 border-white bg-white object-cover shadow-md" />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-xl border-4 border-white bg-primary text-2xl font-bold text-white shadow-md">
                    {emp.first_name?.[0]}{emp.last_name?.[0]}
                  </div>
                )}
                {canManageEmployees && (
                  <>
                    <button type="button" aria-label="Change photo" onClick={() => avatarInputRef.current?.click()}
                      className="absolute -bottom-1.5 -right-1.5 rounded-full bg-slate-900 p-1.5 text-white shadow-lg transition-transform hover:scale-110"
                      title="Change photo">
                      <Camera size={11} />
                    </button>
                    <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                  </>
                )}
              </div>

              <h1 className="text-lg font-bold tracking-tight text-slate-900">{emp.first_name} {emp.last_name}</h1>
              <p className="text-sm font-medium text-slate-500">{emp.designation?.title ?? 'No designation'}</p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusPill status={emp.status} />
                {exitRecord && exitRecord.status !== 'closed' && <ExitStatusPill status={exitRecord.status} />}
                <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-500">
                  {emp.employee_code}
                </span>
              </div>

              {/* Quick contact actions */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                <a href={`mailto:${emp.email}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-primary-soft hover:text-primary">
                  <Mail size={13} /> Email
                </a>
                <a href={emp.phone ? `tel:${emp.phone}` : undefined}
                  className={cn(
                    'inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-semibold transition-colors',
                    emp.phone ? 'text-slate-700 hover:bg-primary-soft hover:text-primary' : 'cursor-default text-slate-300'
                  )}>
                  <Phone size={13} /> Call
                </a>
              </div>
            </div>
          </div>

          {/* At-a-glance card */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">At a Glance</p>
            <div className="space-y-3">
              <GlanceRow icon={Building2} label="Branch" value={emp.branch?.name} />
              <GlanceRow icon={UsersIcon} label="Department" value={emp.department?.name} />
              <GlanceRow icon={Briefcase} label="Employment" value={emp.employment_type?.replace(/_/g, ' ')} capitalize />
              <GlanceRow icon={CalendarDays} label="Joined" value={fmtDate(emp.date_of_joining)} sub={tenure != null ? `${tenure} yrs with the company` : null} />
              <GlanceRow
                icon={User}
                label="Reports to"
                value={emp.reporting_manager ? `${emp.reporting_manager.first_name} ${emp.reporting_manager.last_name}` : 'No manager'}
                link={emp.reporting_manager ? `/employees/${emp.reporting_manager.id}` : null}
              />
            </div>
          </div>

          {/* Direct reports */}
          {(emp.direct_reports?.length ?? 0) > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Direct Reports · {emp.direct_reports.length}
              </p>
              <div className="space-y-1">
                {emp.direct_reports.map((r) => (
                  <Link key={r.id} to={`/employees/${r.id}`}
                    className="group flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-primary-soft">
                    <Avatar name={`${r.first_name ?? ''} ${r.last_name ?? ''}`.trim()} size="sm" />
                    <span className="text-sm font-medium text-slate-700 group-hover:text-primary">
                      {r.first_name} {r.last_name}
                    </span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ══ Right: tabbed content ══════════════════════ */}
        <div className="min-w-0">
          <Tabs className="mb-5" tabs={TABS} value={activeTab} onChange={setActiveTab} />

          {/* ── Overview ── */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <DetailCard icon={User} title="Personal Information">
                <FieldGrid fields={[
                  ['Full Name', `${emp.first_name} ${emp.last_name}`],
                  ['Date of Birth', fmtDate(emp.date_of_birth)],
                  ['Gender', emp.gender, true],
                  ['Marital Status', emp.marital_status, true],
                  ['Blood Group', emp.blood_group],
                  ['Nationality', emp.nationality],
                  ['Aadhaar / National ID', emp.national_id],
                  ['PAN', emp.tax_id],
                  ['UAN (PF)', emp.uan],
                  ['ESI IP Number', emp.esi_number],
                  ['Tax Regime', emp.tax_regime ? `${emp.tax_regime === 'old' ? 'Old' : 'New'} regime` : null],
                  ['Statutory', [emp.pf_opted_out && 'PF opted out', emp.pt_exempt && 'PT exempt'].filter(Boolean).join(' · ') || 'PF · PT applicable'],
                ]} />
              </DetailCard>

              <DetailCard icon={Mail} title="Contact & Address">
                <FieldGrid fields={[
                  ['Work Email', emp.email],
                  ['Personal Email', emp.personal_email],
                  ['Phone', emp.phone],
                  ['Address', [emp.address_line1, emp.address_line2].filter(Boolean).join(', ') || null],
                  ['City / State', [emp.city, emp.state].filter(Boolean).join(', ') || null],
                  ['Country / Postal Code', [emp.country, emp.postal_code].filter(Boolean).join(' — ') || null],
                ]} />
              </DetailCard>

              <DetailCard icon={Briefcase} title="Employment Details">
                <FieldGrid fields={[
                  ['Employee Code', emp.employee_code],
                  ['Biometric Device Code', emp.biometric_emp_code],
                  ['Weekly Off', Array.isArray(emp.weekly_off_days) ? (emp.weekly_off_days.map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ') || 'None') : 'Branch default'],
                  ['Branch', emp.branch?.name],
                  ['Department', emp.department?.name],
                  ['Designation', emp.designation?.title],
                  ['Employment Type', emp.employment_type?.replace(/_/g, ' '), true],
                  ['Date of Joining', fmtDate(emp.date_of_joining)],
                  ['Probation Ends', fmtDate(emp.probation_end_date)],
                  ['Notice Period', emp.notice_period_days != null ? `${emp.notice_period_days} days` : null],
                  ['Work Location', emp.work_location],
                  ['Geo-fencing', { anywhere: 'Off — can punch anywhere', sites: 'On — specific sites' }[emp.geofence_mode] ?? 'On — branch sites'],
                  ['Reporting Manager', emp.reporting_manager ? `${emp.reporting_manager.first_name} ${emp.reporting_manager.last_name}` : null],
                ]} />
              </DetailCard>

              <Card padded={false}>
                <CardHeader icon={Clock} title="Work Shift" actions={canManageEmployees && (
                  <Button variant="ghost" size="sm" onClick={() => setShiftModalOpen(true)}>{shiftAssignment ? 'Change shift' : 'Assign shift'}</Button>
                )} />
                <div className="p-5">
                {shiftAssignment ? (
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                    <p className="text-sm font-bold text-slate-800">{shiftAssignment.shift.name}</p>
                    <p className="text-sm text-slate-500">
                      {clock12(shiftAssignment.shift.start_time)} – {clock12(shiftAssignment.shift.end_time)}
                    </p>
                    <p className="text-xs text-slate-500">Since {fmtDate(shiftAssignment.effective_from)}</p>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    No shift assigned — attendance won't be checked for lateness until one is set.
                  </p>
                )}
                </div>
              </Card>

              <div className="grid gap-5 xl:grid-cols-2">
                <DetailCard icon={Landmark} title="Bank & Payment">
                  <FieldGrid cols={1} fields={[
                    ['Payment Method', emp.payment_method?.replace(/_/g, ' '), true],
                    ['Bank', [emp.bank_name, emp.bank_branch].filter(Boolean).join(' — ') || null],
                    ['Account Number', emp.bank_account_number],
                    ['IFSC / Routing Code', emp.bank_ifsc_code],
                  ]} />
                </DetailCard>

                <DetailCard icon={PhoneCall} title="Emergency Contact">
                  <FieldGrid cols={1} fields={[
                    ['Name', emp.emergency_contact_name],
                    ['Phone', emp.emergency_contact_phone],
                    ['Relationship', emp.emergency_contact_relation, true],
                  ]} />
                </DetailCard>
              </div>

              {emp.notes && canManageEmployees && (
                <div className="rounded-xl border border-amber-200/70 bg-amber-50/70 p-5">
                  <div className="mb-2 flex items-center gap-2">
                    <StickyNote size={14} className="text-amber-500" />
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-600">HR Notes — internal only</p>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{emp.notes}</p>
                </div>
              )}
            </div>
          )}

          {/* ── Documents ── */}
          {activeTab === 'documents' && (
            <Card padded={false}>
              <CardHeader icon={FolderOpen} title="Documents" actions={canManageEmployees && (
                  <label className={buttonClass({ className: cn('cursor-pointer focus-within:outline-2 focus-within:outline-ring', uploading && 'cursor-not-allowed opacity-60') })}>
                    {uploading ? <Spinner className="h-3.5 w-3.5 border-white border-t-transparent" /> : <Upload size={13} />}
                    Upload
                    <input type="file" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" className="sr-only" onChange={handleFileUpload} disabled={uploading} />
                  </label>
              )} />
              <div className="space-y-2 p-5">
                {(Array.isArray(docsData) ? docsData : []).length === 0 && (
                  <EmptyState icon={FolderOpen} title="No documents uploaded yet." />
                )}
                {(Array.isArray(docsData) ? docsData : []).map((doc) => (
                  <div key={doc.id}
                    className="group flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50/50 p-3 transition-colors hover:border-primary/20 hover:bg-primary-soft">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-primary shadow-sm">
                      <FileText size={15} />
                    </div>
                    <button type="button" onClick={() => openEmployeeDocument(emp.id, doc)}
                      className="min-w-0 flex-1 truncate text-left text-sm font-medium text-slate-700 hover:text-primary hover:underline">
                      {doc.file_name}
                    </button>
                    <span className="text-xs text-slate-500">{(doc.size / 1024).toFixed(1)} KB</span>
                    {canManageEmployees && (
                      <IconButton icon={X} tone="danger" label={`Delete ${doc.file_name}`} onClick={() => setDeletingDoc(doc)} />
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* ── Attendance ── */}
          {activeTab === 'attendance' && (
            <DataTableCard
              icon={Clock}
              title="Recent Attendance"
              loading={loadingAttendance}
              empty="No attendance records yet."
              rows={attendanceData?.data ?? []}
              columns={[
                { key: 'date', label: 'Date', render: (a) => <span className="font-medium text-slate-800">{fmtDate(a.date)}</span> },
                { key: 'check_in', label: 'Check In', render: (a) => fmtTime(a.check_in) },
                { key: 'check_out', label: 'Check Out', render: (a) => fmtTime(a.check_out) },
                { key: 'hours', label: 'Hours', render: (a) => (a.worked_minutes != null ? `${Math.round(a.worked_minutes / 60 * 10) / 10}h` : '—') },
                { key: 'status', label: 'Status', render: (a) => (
                  <div className="flex items-center gap-1.5">
                    <StatusPill status={a.status} />
                    {a.late_by_minutes > 0 && <span className="text-2xs font-medium text-amber-600">+{a.late_by_minutes}m</span>}
                  </div>
                ) },
              ]}
            />
          )}

          {/* ── Leave ── */}
          {activeTab === 'leave' && (
            <DataTableCard
              icon={CalendarDays}
              title="Leave History"
              loading={loadingLeave}
              empty="No leave records yet."
              rows={leaveData?.data ?? []}
              columns={[
                { key: 'type', label: 'Type', render: (l) => <span className="font-medium text-slate-800">{l.leave_type?.name ?? '—'}</span> },
                { key: 'from', label: 'From', render: (l) => fmtDate(l.start_date) },
                { key: 'to', label: 'To', render: (l) => fmtDate(l.end_date) },
                { key: 'days', label: 'Days', render: (l) => l.days_requested ?? '—' },
                { key: 'status', label: 'Status', render: (l) => <StatusPill status={l.status} /> },
                { key: 'reason', label: 'Reason', render: (l) => <span className="block max-w-[180px] truncate text-slate-500">{l.reason ?? '—'}</span> },
              ]}
            />
          )}

          {/* ── Payroll ── */}
          {activeTab === 'exit' && exitRecord && <ExitTab key={exitRecord.id} employee={emp} exit={exitRecord} />}

          {activeTab === 'payroll' && canViewSalary && (
            <div className="space-y-4">
              {canManageSalary && (
                <div className="flex items-center justify-end">
                  <Link to={`/employees/${id}/salary`} className={buttonClass({ variant: 'secondary' })}>
                    <Wallet size={16} aria-hidden="true" /> Manage salary structure
                  </Link>
                </div>
              )}

              <Card padded={false}>
                <CardHeader icon={Landmark} title="Salary Structure" />
                {loadingSalary ? (
                  <div className="flex justify-center py-12"><Spinner className="h-7 w-7" /></div>
                ) : !salary.current.length ? (
                  <EmptyState icon={Landmark} title={salaryData?.length ? 'No salary lines are in effect today.' : 'No salary structure configured yet.'} />
                ) : (
                  <div className="px-5 pb-5 pt-2">
                    <div className="divide-y divide-slate-50">
                      {salary.current.map((s) => (
                        <div key={s.id} className="flex items-center justify-between py-2.5">
                          <div>
                            <p className="text-sm font-semibold text-slate-800">{s.component?.name ?? '—'}</p>
                            <p className="text-xs text-slate-500">
                              Effective {fmtDate(s.effective_from)}{s.effective_to ? ` – ${fmtDate(s.effective_to)}` : ''}
                            </p>
                          </div>
                          <span className="text-right">
                            <span className="block text-sm font-semibold tabular-nums text-slate-900">
                              {s.component?.type === 'deduction' ? '−' : ''}{money(s.monthly)}
                            </span>
                            {s.component?.calculation_type === 'percentage' && (
                              <span className="block text-xs text-slate-500">{Number(s.amount)}% of {s.component?.percentage_of === 'gross' ? 'gross' : 'basic'}</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-3">
                      <div>
                        <p className="text-sm font-bold text-slate-700">Net monthly</p>
                        <p className="text-xs text-slate-500">Gross {money(salary.summary.gross)} − fixed deductions. Statutory deductions are worked out in payroll.</p>
                      </div>
                      <p className="text-base font-bold tabular-nums text-slate-900">{money(salary.summary.net)}</p>
                    </div>
                  </div>
                )}
              </Card>

              <DataTableCard
                icon={Wallet}
                title="Payslips"
                loading={loadingPayroll}
                empty="No payslips generated yet."
                rows={payslipData?.data ?? []}
                columns={[
                  { key: 'period', label: 'Period', render: (p) => <span className="font-medium text-slate-800">{p.payroll_run?.month ? monthLabel(p.payroll_run.month, p.payroll_run.year) : '—'}</span> },
                  { key: 'gross', label: 'Gross Pay', align: 'right', render: (p) => money(p.gross_pay ?? 0) },
                  { key: 'deductions', label: 'Deductions', align: 'right', render: (p) => money(p.total_deductions ?? 0) },
                  { key: 'net', label: 'Net Pay', align: 'right', render: (p) => <span className="font-semibold text-slate-900">{money(p.net_pay ?? 0)}</span> },
                  { key: 'status', label: 'Status', render: (p) => <StatusPill status={p.status} /> },
                  { key: 'pdf', label: '', align: 'right', render: (p) => <Button variant="ghost" size="sm" onClick={() => openPayslipPdf(p.id).catch(() => {})}>PDF</Button> },
                ]}
              />
            </div>
          )}
        </div>
      </div>

      {shiftModalOpen && (
        <AssignShiftModal
          employee={emp}
          current={shiftAssignment}
          onClose={() => setShiftModalOpen(false)}
          onSaved={() => {
            qc.invalidateQueries({ queryKey: ['employee-shift', id] })
            setShiftModalOpen(false)
          }}
        />
      )}

      {deletingDoc && (
        <ConfirmDialog danger title="Delete this document?"
          message={`“${deletingDoc.file_name}” will be permanently deleted from ${emp.first_name}'s profile.`}
          confirmLabel="Delete" isPending={deleteDoc.isPending} error={deleteDoc.error}
          onConfirm={() => deleteDoc.mutate(deletingDoc.id)} onCancel={() => { setDeletingDoc(null); deleteDoc.reset() }} />
      )}
      {initiatingExit && (
        <InitiateExitModal employee={emp} onClose={() => setInitiatingExit(false)}
          onDone={() => {
            setInitiatingExit(false)
            qc.invalidateQueries({ queryKey: ['employee-exit', id] })
            qc.invalidateQueries({ queryKey: ['employee', id] })
            setActiveTab('exit')
          }} />
      )}
      {confirmTerminate && (
        <ConfirmDialog danger title={`Terminate ${emp.first_name} ${emp.last_name}?`}
          message="Their status will be set to terminated and they will no longer appear in active lists or payroll."
          confirmLabel="Terminate" isPending={terminateMutation.isPending} error={terminateMutation.error}
          onConfirm={() => terminateMutation.mutate()} onCancel={() => { setConfirmTerminate(false); terminateMutation.reset() }} />
      )}
    </div>
  )
}

/* ── building blocks ─────────────────────────────────── */

function AssignShiftModal({ employee, current, onClose, onSaved }) {
  const [shiftId, setShiftId] = useState(current?.shift_id ?? '')
  const [effectiveFrom, setEffectiveFrom] = useState(todayISO())

  const { data: shifts } = useQuery({
    queryKey: ['shifts', employee.branch_id],
    queryFn: () => shiftApi.list({ branch_id: employee.branch_id }).then((r) => r.data?.data ?? r.data ?? []),
  })

  const mutation = useMutation({
    mutationFn: () => shiftApi.assign(shiftId, { employee_id: employee.id, effective_from: effectiveFrom }),
    onSuccess: onSaved,
  })

  function submit(e) {
    e.preventDefault()
    if (!shiftId) return
    mutation.mutate()
  }

  return (
    <Modal size="sm" title={`${current ? 'Change' : 'Assign'} shift`} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" form="assign-shift-form" loading={mutation.isPending} disabled={!shiftId}>Save</Button>
      </>}>
      <form id="assign-shift-form" onSubmit={submit} className="space-y-4">
        <ErrorBanner error={mutation.error} message={mutation.error && !mutation.error.response?.data?.message ? 'Could not assign the shift.' : undefined} />

        <Field label="Shift" required>
          <Select required value={shiftId} onChange={(e) => setShiftId(e.target.value)}>
            <option value="">Select a shift…</option>
            {(Array.isArray(shifts) ? shifts : []).map((s) => (
              <option key={s.id} value={s.id}>{s.name} ({clock12(s.start_time)} – {clock12(s.end_time)})</option>
            ))}
          </Select>
          {(Array.isArray(shifts) ? shifts : []).length === 0 && (
            <p className="mt-1 text-xs text-amber-600">No shifts exist for this branch yet — create one in Shift Settings first.</p>
          )}
        </Field>

        <Field label="Effective from" hint={current ? 'The current shift will end the day before this date.' : undefined}>
          <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
        </Field>
      </form>
    </Modal>
  )
}

function GlanceRow({ icon: Icon, label, value, sub, link, capitalize }) {
  const content = (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
        <Icon size={13} />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-slate-500">{label}</p>
        <p className={cn('truncate text-sm font-semibold text-slate-800', capitalize && 'capitalize', link && 'text-primary')}>
          {value ?? '—'}
        </p>
        {sub && <p className="text-xs text-slate-500">{sub}</p>}
      </div>
    </div>
  )
  return link ? <Link to={link} className="block rounded-lg transition-colors hover:bg-primary-soft">{content}</Link> : content
}

function DetailCard({ icon, title, children }) {
  return (
    <Card padded={false}>
      <CardHeader icon={icon} title={title} />
      <div className="p-5">{children}</div>
    </Card>
  )
}

function FieldGrid({ fields, cols = 2 }) {
  return (
    <dl className={cn('grid gap-x-8 gap-y-4', cols === 2 && 'sm:grid-cols-2')}>
      {fields.map(([label, value, capitalize]) => (
        <div key={label}>
          <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
          <dd className={cn('mt-1 text-xs font-medium text-slate-800 break-words', capitalize && value && 'capitalize', !value && 'font-normal text-slate-300')}>
            {value || 'Not added'}
          </dd>
        </div>
      ))}
    </dl>
  )
}

function DataTableCard({ icon, title, loading, columns, rows, empty }) {
  return (
    <Card padded={false} className="overflow-hidden">
      <CardHeader icon={icon} title={title} />
      {loading
        ? <div className="flex justify-center py-12"><Spinner className="h-7 w-7" /></div>
        : <Table columns={columns} rows={rows} empty={<EmptyState icon={icon} title={empty} />} />}
    </Card>
  )
}
