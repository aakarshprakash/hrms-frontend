import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, User, MapPin, Briefcase, Landmark, PhoneCall, Pencil, Check, ShieldCheck } from 'lucide-react'
import { employeeApi } from '@/lib/api/employees'
import { payrollGroupApi } from '@/lib/api/payroll'
import { useRole } from '@/hooks/useRole'
import { departmentApi, designationApi, branchApi, workLocationApi } from '@/lib/api/departments'
import { shiftApi } from '@/lib/api/shifts'
import { Spinner } from '@/components/ui/Spinner'
import AddEmployeeWizard from './AddEmployeeWizard'
import { Select, Button, IconButton, Card, CardHeader, Field, Input, Textarea, ErrorBanner, Avatar } from '@/components/ui/kit'
import { todayISO, clock12 } from '@/lib/format'

const optional = (s) => s.optional().or(z.literal(''))

const schema = z.object({
  // Personal
  first_name: z.string().min(1, 'Required'),
  last_name: z.string().optional(),
  email: z.string().email('Valid email required'),
  personal_email: optional(z.string().email('Valid email required')),
  phone: optional(z.string()),
  date_of_birth: optional(z.string()),
  gender: optional(z.enum(['male', 'female', 'other'])),
  marital_status: optional(z.enum(['single', 'married', 'divorced', 'widowed'])),
  blood_group: optional(z.string()),
  nationality: optional(z.string()),
  national_id: optional(z.string()),
  tax_id: optional(z.string()),
  // Address
  address_line1: optional(z.string()),
  address_line2: optional(z.string()),
  city: optional(z.string()),
  state: optional(z.string()),
  country: optional(z.string()),
  postal_code: optional(z.string()),
  // Emergency
  emergency_contact_name: optional(z.string()),
  emergency_contact_phone: optional(z.string()),
  emergency_contact_relation: optional(z.string()),
  // Bank
  bank_name: optional(z.string()),
  bank_branch: optional(z.string()),
  bank_account_number: optional(z.string()),
  bank_ifsc_code: optional(z.string()),
  payment_method: optional(z.enum(['bank_transfer', 'cash', 'cheque'])),
  // Employment
  employee_code: z.string().min(1, 'Required'),
  biometric_emp_code: optional(z.string()),
  date_of_joining: z.string().min(1, 'Required'),
  employment_type: z.enum(['full_time', 'part_time', 'contract', 'intern']),
  probation_end_date: optional(z.string()),
  notice_period_days: optional(z.coerce.number().min(0).max(365)),
  work_location_id: optional(z.coerce.number()),
  status: z.enum(['active', 'inactive', 'terminated']).default('active'),
  notes: optional(z.string()),
  // Organisation
  branch_id: z.coerce.number().min(1, 'Required'),
  department_id: optional(z.coerce.number()),
  designation_id: optional(z.coerce.number()),
  reporting_manager_id: optional(z.coerce.number()),
  shift_id: optional(z.coerce.number()),
  // Statutory & payroll
  uan: optional(z.string().regex(/^\d{12}$/, 'UAN is 12 digits')),
  pf_number: optional(z.string()),
  esi_number: optional(z.string()),
  pf_opted_out: z.boolean().optional(),
  pt_exempt: z.boolean().optional(),
  payroll_group_id: optional(z.coerce.number()),
  tax_regime: z.enum(['new', 'old']).optional(),
  declared_deductions: optional(z.coerce.number().min(0)),
  weekly_off_mode: z.enum(['branch', 'custom']).optional(),
  weekly_off_days: z.any().optional(),
  geofence_mode: z.enum(['branch', 'anywhere', 'sites']).optional(),
})

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function Section({ id, icon, title, subtitle, children }) {
  return (
    <Card id={id} padded={false} className="scroll-mt-24 overflow-hidden">
      <CardHeader icon={icon} title={title} subtitle={subtitle} />
      <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </Card>
  )
}

export default function EmployeeFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)

  if (!isEdit) {
    return <AddEmployeeWizard />
  }

  return <EditEmployeeForm id={id} />
}

function EditEmployeeForm({ id }) {
  const navigate = useNavigate()
  const qc = useQueryClient()

  const { data: existing, isLoading: loadingExisting } = useQuery({
    queryKey: ['employee', id],
    queryFn: () => employeeApi.get(id).then((r) => r.data.data),
  })

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchApi.list().then((r) => r.data?.data ?? []),
  })

  const {
    register, handleSubmit, watch, reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { employment_type: 'full_time', status: 'active' },
  })

  const selectedBranch = watch('branch_id')
  const selectedDept = watch('department_id')

  const { data: deptsData, isLoading: loadingDepts } = useQuery({
    queryKey: ['departments', String(selectedBranch ?? '')],
    queryFn: () => departmentApi.list({ branch_id: selectedBranch }).then((r) => r.data?.data ?? r.data ?? []),
    enabled: !!selectedBranch,
  })

  // The branch list is fetched once and narrowed by department here, so changing department is instant.
  const { data: branchDesigs, isLoading: loadingDesigs } = useQuery({
    queryKey: ['designations', String(selectedBranch ?? '')],
    queryFn: () => designationApi.list({ branch_id: selectedBranch }).then((r) => r.data?.data ?? []),
    enabled: !!selectedBranch,
  })
  const desigData = (branchDesigs ?? []).filter((d) => !selectedDept || String(d.department_id) === String(selectedDept))

  const { data: managersData, isLoading: loadingManagers } = useQuery({
    queryKey: ['employees', 'managers', String(selectedBranch ?? '')],
    queryFn: () => employeeApi.list({ branch_id: selectedBranch, status: 'active', per_page: 200, fields: 'lite' }).then((r) => r.data?.data ?? []),
    enabled: !!selectedBranch,
  })

  const { data: workLocations = [] } = useQuery({
    queryKey: ['work-locations', 'active'],
    queryFn: () => workLocationApi.list({ active: 1 }).then((r) => r.data.data),
  })
  const { data: shiftsData } = useQuery({
    queryKey: ['shifts', String(selectedBranch ?? '')],
    queryFn: () => shiftApi.list({ branch_id: selectedBranch }).then((r) => r.data?.data ?? r.data ?? []),
    enabled: !!selectedBranch,
  })

  const { data: currentShift } = useQuery({
    queryKey: ['employee-shift', id],
    queryFn: () => shiftApi.employeeAssignments(id).then((r) => r.data?.data?.current ?? null),
  })

  const { can } = useRole()
  const canPayroll = can('payroll.manage')
  const { data: payrollGroups = [] } = useQuery({
    queryKey: ['payroll-groups', 'options', String(selectedBranch ?? '')],
    queryFn: () => payrollGroupApi.list({ branch_id: selectedBranch }).then((r) => r.data?.data ?? []),
    enabled: !!selectedBranch && canPayroll,
  })

  useEffect(() => {
    if (existing) {
      const str = (v) => v ?? ''
      reset({
        shift_id: currentShift?.shift_id ?? '',
        first_name: str(existing.first_name),
        last_name: str(existing.last_name),
        email: str(existing.email),
        personal_email: str(existing.personal_email),
        phone: str(existing.phone),
        date_of_birth: existing.date_of_birth?.slice(0, 10) ?? '',
        gender: str(existing.gender),
        marital_status: str(existing.marital_status),
        blood_group: str(existing.blood_group),
        nationality: str(existing.nationality),
        national_id: str(existing.national_id),
        tax_id: str(existing.tax_id),
        address_line1: str(existing.address_line1),
        address_line2: str(existing.address_line2),
        city: str(existing.city),
        state: str(existing.state),
        country: str(existing.country),
        postal_code: str(existing.postal_code),
        emergency_contact_name: str(existing.emergency_contact_name),
        emergency_contact_phone: str(existing.emergency_contact_phone),
        emergency_contact_relation: str(existing.emergency_contact_relation),
        bank_name: str(existing.bank_name),
        bank_branch: str(existing.bank_branch),
        bank_account_number: str(existing.bank_account_number),
        bank_ifsc_code: str(existing.bank_ifsc_code),
        payment_method: str(existing.payment_method),
        employee_code: str(existing.employee_code),
        biometric_emp_code: str(existing.biometric_emp_code),
        date_of_joining: existing.date_of_joining?.slice(0, 10) ?? '',
        employment_type: existing.employment_type,
        probation_end_date: existing.probation_end_date?.slice(0, 10) ?? '',
        notice_period_days: existing.notice_period_days ?? '',
        work_location_id: str(existing.work_location_id),
        status: existing.status,
        notes: str(existing.notes),
        branch_id: existing.branch_id,
        department_id: existing.department_id ?? '',
        designation_id: existing.designation_id ?? '',
        reporting_manager_id: existing.reporting_manager_id ?? '',
        uan: str(existing.uan),
        pf_number: str(existing.pf_number),
        esi_number: str(existing.esi_number),
        pf_opted_out: !!existing.pf_opted_out,
        pt_exempt: !!existing.pt_exempt,
        payroll_group_id: existing.payroll_group_id ?? '',
        tax_regime: existing.tax_regime ?? 'new',
        declared_deductions: existing.declared_deductions ?? 0,
        weekly_off_mode: Array.isArray(existing.weekly_off_days) ? 'custom' : 'branch',
        weekly_off_days: (existing.weekly_off_days ?? []).map(String),
        geofence_mode: existing.geofence_mode ?? 'branch',
      })
    }
  }, [existing, currentShift, reset])

  const mutation = useMutation({
    mutationFn: (data) => employeeApi.update(id, data),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['employees'] })
      qc.invalidateQueries({ queryKey: ['employee', id] })
      const empId = res.data?.data?.id ?? id
      navigate(`/employees/${empId}`)
    },
  })

  async function onSubmit(data) {
    const optionalIds = ['department_id', 'designation_id', 'reporting_manager_id', 'work_location_id', 'payroll_group_id']
    const required = ['first_name', 'email', 'employee_code', 'date_of_joining', 'employment_type', 'branch_id', 'status']
    // shift isn't an employee field (handled separately below); weekly offs are a mode + days pair.
    const { shift_id, weekly_off_mode, weekly_off_days, ...rest } = data
    const payload = {
      weekly_off_days: weekly_off_mode === 'custom' ? [].concat(weekly_off_days || []).map(Number) : null,
    }
    if (rest.declared_deductions === '' || rest.declared_deductions === undefined) rest.declared_deductions = 0
    for (const [key, value] of Object.entries(rest)) {
      if (Number.isNaN(value)) continue
      const isEmpty = value === '' || value === undefined || (optionalIds.includes(key) && !value)
      if (isEmpty) {
        // An emptied field clears the stored value rather than being omitted.
        if (!required.includes(key)) payload[key] = null
        continue
      }
      payload[key] = value
    }
    // Payroll group: only people who manage payroll set it, and a group of another branch can't stay.
    if (!canPayroll) delete payload.payroll_group_id
    else if (payload.payroll_group_id && !payrollGroups.some((g) => g.id === Number(payload.payroll_group_id))) payload.payroll_group_id = null
    await mutation.mutateAsync(payload)

    if (shift_id && Number(shift_id) !== currentShift?.shift_id) {
      await shiftApi.assign(shift_id, { employee_id: id, effective_from: todayISO() })
      qc.invalidateQueries({ queryKey: ['employee-shift', id] })
    }
  }

  if (loadingExisting) {
    return <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
  }

  // Kit inputs carry the base styling; this only adds the error ring.
  const errCls = (name) => errors[name] && 'border-rose-400 ring-3 ring-rose-500/15'

  const input = (name, opts = {}) => (
    <Input type={opts.type ?? 'text'} placeholder={opts.placeholder} {...register(name)} className={errCls(name)} />
  )

  const select = (name, options, loading) => (
    <Select {...register(name)} className={errCls(name)} loading={loading}>
      {options.map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}
    </Select>
  )

  const NAV_SECTIONS = [
    { id: 'sec-personal', icon: User, label: 'Personal Details' },
    { id: 'sec-address', icon: MapPin, label: 'Address' },
    { id: 'sec-employment', icon: Briefcase, label: 'Employment' },
    { id: 'sec-bank', icon: Landmark, label: 'Bank & Payment' },
    { id: 'sec-statutory', icon: ShieldCheck, label: 'Statutory & Payroll' },
    { id: 'sec-emergency', icon: PhoneCall, label: 'Emergency Contact' },
  ]

  function jumpTo(sectionId) {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <IconButton icon={ArrowLeft} label="Back" onClick={() => navigate(-1)} />
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <Pencil size={18} />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Edit Employee</h1>
            <p className="text-sm text-slate-500">
              Updating {existing?.first_name} {existing?.last_name}'s profile
            </p>
          </div>
        </div>
      </div>

      <ErrorBanner error={mutation.error} className="mb-4" />

      <div className="grid gap-6 lg:grid-cols-[240px_1fr] items-start">
        {/* Sticky profile + section nav */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card className="text-center">
            <Avatar name={`${existing?.first_name ?? ''} ${existing?.last_name ?? ''}`.trim()} src={existing?.avatar_url} size="xl" className="mx-auto" />
            <p className="mt-3 text-sm font-bold text-slate-900">{existing?.first_name} {existing?.last_name}</p>
            <p className="font-mono text-xs text-slate-500">{existing?.employee_code}</p>
          </Card>

          <nav className="hidden rounded-xl border border-slate-200 bg-white p-2 shadow-sm lg:block">
            {NAV_SECTIONS.map((s) => (
              <button key={s.id} type="button" onClick={() => jumpTo(s.id)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900">
                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-slate-500 ring-1 ring-slate-200/70">
                  <s.icon size={12} />
                </div>
                {s.label}
              </button>
            ))}
          </nav>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 min-w-0">
        <Section id="sec-personal" icon={User} title="Personal Details" subtitle="Identity and personal information">
          <Field label="First Name" error={errors.first_name?.message} required>{input('first_name')}</Field>
          <Field label="Last Name" error={errors.last_name?.message}>{input('last_name')}</Field>
          <Field label="Work Email" error={errors.email?.message} required>{input('email', { type: 'email' })}</Field>
          <Field label="Personal Email" error={errors.personal_email?.message}>{input('personal_email', { type: 'email' })}</Field>
          <Field label="Phone" error={errors.phone?.message}>{input('phone', { type: 'tel' })}</Field>
          <Field label="Date of Birth" error={errors.date_of_birth?.message}>{input('date_of_birth', { type: 'date' })}</Field>
          <Field label="Gender" error={errors.gender?.message}>
            {select('gender', [['', 'Select'], ['male', 'Male'], ['female', 'Female'], ['other', 'Other']])}
          </Field>
          <Field label="Marital Status" error={errors.marital_status?.message}>
            {select('marital_status', [['', 'Select'], ['single', 'Single'], ['married', 'Married'], ['divorced', 'Divorced'], ['widowed', 'Widowed']])}
          </Field>
          <Field label="Blood Group" error={errors.blood_group?.message}>
            {select('blood_group', [['', 'Select'], ['A+', 'A+'], ['A-', 'A-'], ['B+', 'B+'], ['B-', 'B-'], ['AB+', 'AB+'], ['AB-', 'AB-'], ['O+', 'O+'], ['O-', 'O-']])}
          </Field>
          <Field label="Nationality" error={errors.nationality?.message}>{input('nationality')}</Field>
          <Field label="Aadhaar / National ID" error={errors.national_id?.message}>{input('national_id')}</Field>
          <Field label="PAN / Tax ID" error={errors.tax_id?.message}>{input('tax_id', { placeholder: 'ABCDE1234F' })}</Field>
        </Section>

        <Section id="sec-address" icon={MapPin} title="Address" subtitle="Current residential address">
          <Field label="Address Line 1" error={errors.address_line1?.message} className="sm:col-span-2">{input('address_line1')}</Field>
          <Field label="Address Line 2" error={errors.address_line2?.message}>{input('address_line2')}</Field>
          <Field label="City" error={errors.city?.message}>{input('city')}</Field>
          <Field label="State" error={errors.state?.message}>{input('state')}</Field>
          <Field label="Country" error={errors.country?.message}>{input('country')}</Field>
          <Field label="Postal Code" error={errors.postal_code?.message}>{input('postal_code')}</Field>
        </Section>

        <Section id="sec-employment" icon={Briefcase} title="Employment" subtitle="Job, organisation and reporting line">
          <Field label="Employee Code" error={errors.employee_code?.message} required>{input('employee_code')}</Field>
          <Field label="Biometric Device Code" error={errors.biometric_emp_code?.message}>
            {input('biometric_emp_code', { placeholder: 'ID on the biometric device, e.g. 22' })}
          </Field>
          <Field label="Date of Joining" error={errors.date_of_joining?.message} required>{input('date_of_joining', { type: 'date' })}</Field>
          <Field label="Employment Type" error={errors.employment_type?.message} required>
            {select('employment_type', [['full_time', 'Full Time'], ['part_time', 'Part Time'], ['contract', 'Contract'], ['intern', 'Intern']])}
          </Field>
          <Field label="Branch" error={errors.branch_id?.message} required>
            {select('branch_id', [['', 'Select branch'], ...(branchesData ?? []).map((b) => [b.id, b.name])])}
          </Field>
          <Field label="Department" error={errors.department_id?.message}>
            {select('department_id', [['', 'Select department'], ...(Array.isArray(deptsData) ? deptsData : []).map((d) => [d.id, d.name])], loadingDepts)}
          </Field>
          <Field label="Designation" error={errors.designation_id?.message}>
            {select('designation_id', [['', 'Select designation'], ...(Array.isArray(desigData) ? desigData : []).map((d) => [d.id, d.title])], loadingDesigs)}
          </Field>
          <Field label="Shift" error={errors.shift_id?.message}>
            {select('shift_id', [
              ['', 'No shift assigned'],
              ...(Array.isArray(shiftsData) ? shiftsData : []).map((s) => [s.id, `${s.name} (${clock12(s.start_time)} – ${clock12(s.end_time)})`]),
            ])}
            <p className="mt-1 text-xs text-slate-500">Used to detect late arrivals and half-days automatically.</p>
          </Field>
          <Field label="Reporting Manager" error={errors.reporting_manager_id?.message}>
            {select('reporting_manager_id', [
              ['', 'None'],
              ...(Array.isArray(managersData) ? managersData : [])
                .filter((m) => String(m.id) !== String(id))
                .map((m) => [m.id, `${m.first_name} ${m.last_name} (${m.employee_code})`]),
            ], loadingManagers)}
          </Field>
          <Field label="Probation End Date" error={errors.probation_end_date?.message}>{input('probation_end_date', { type: 'date' })}</Field>
          <Field label="Notice Period (days)" error={errors.notice_period_days?.message}>{input('notice_period_days', { type: 'number' })}</Field>
          <Field label="Work Location" error={errors.work_location_id?.message}>
            {select('work_location_id', [['', workLocations.length ? 'Not set' : 'Add locations under Organisation → Work Locations'], ...workLocations.map((l) => [l.id, l.name])])}
          </Field>
          <Field label="Status" error={errors.status?.message}>
            {select('status', [['active', 'Active'], ['inactive', 'Inactive'], ['terminated', 'Terminated']])}
          </Field>
          <Field label="Weekly off" error={errors.weekly_off_mode?.message} className="sm:col-span-2">
            {select('weekly_off_mode', [['branch', 'Same as branch'], ['custom', 'Personal weekly off (staggered)']])}
            {watch('weekly_off_mode') === 'custom' && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {WEEKDAYS.map((d, i) => (
                  <label key={d} className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 has-[:checked]:border-primary has-[:checked]:bg-primary-soft has-[:checked]:text-primary">
                    <input type="checkbox" value={String(i)} {...register('weekly_off_days')} className="h-3 w-3" /> {d}
                  </label>
                ))}
              </div>
            )}
          </Field>
          <Field label="Geo-fencing" error={errors.geofence_mode?.message}>
            {select('geofence_mode', [
              ['branch', 'On — punch only at branch sites'],
              ['anywhere', 'Off — can punch anywhere (sales, travelling)'],
              ...(watch('geofence_mode') === 'sites' ? [['sites', 'On — specific sites (set in Geo-fencing)']] : []),
            ])}
          </Field>
          <Field label="Notes" error={errors.notes?.message} className="sm:col-span-2 lg:col-span-3">
            <Textarea rows={2} {...register('notes')} className={errCls('notes')}
              placeholder="Internal HR notes (not visible to the employee)" />
          </Field>
        </Section>

        <Section id="sec-bank" icon={Landmark} title="Bank & Payment" subtitle="Used for payroll disbursement">
          <Field label="Payment Method" error={errors.payment_method?.message}>
            {select('payment_method', [['', 'Select'], ['bank_transfer', 'Bank Transfer'], ['cash', 'Cash'], ['cheque', 'Cheque']])}
          </Field>
          <Field label="Bank Name" error={errors.bank_name?.message}>{input('bank_name')}</Field>
          <Field label="Bank Branch" error={errors.bank_branch?.message}>{input('bank_branch')}</Field>
          <Field label="Account Number" error={errors.bank_account_number?.message}>{input('bank_account_number')}</Field>
          <Field label="IFSC / Routing Code" error={errors.bank_ifsc_code?.message}>{input('bank_ifsc_code')}</Field>
        </Section>

        <Section id="sec-statutory" icon={ShieldCheck} title="Statutory & Payroll" subtitle="PF, ESI, professional tax and income tax">
          <Field label="UAN (PF)" error={errors.uan?.message}>{input('uan', { placeholder: '12-digit UAN' })}</Field>
          <Field label="PF member ID" error={errors.pf_number?.message}>{input('pf_number')}</Field>
          <Field label="ESI IP number" error={errors.esi_number?.message}>{input('esi_number')}</Field>
          <Field label="Income tax regime" error={errors.tax_regime?.message}>
            {select('tax_regime', [['new', 'New regime (default)'], ['old', 'Old regime']])}
          </Field>
          {canPayroll && (
            <Field label="Payroll group" error={errors.payroll_group_id?.message}>
              {select('payroll_group_id', [['', payrollGroups.length ? 'Not in any group' : 'No groups in this branch'], ...payrollGroups.map((g) => [g.id, g.name])])}
              <p className="mt-1 text-xs text-slate-500">Groups are paid in their own payroll runs. Set them up under Payroll → Payroll Groups.</p>
            </Field>
          )}
          {watch('tax_regime') === 'old' && (
            <Field label="Declared deductions / year (₹)" error={errors.declared_deductions?.message}>
              {input('declared_deductions', { type: 'number', placeholder: '80C, 80D, HRA exemption…' })}
            </Field>
          )}
          <div className="flex flex-col justify-end gap-2 pb-1 sm:col-span-2 lg:col-span-1">
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" {...register('pf_opted_out')} className="h-4 w-4 rounded" /> Not a PF member (opted out)</label>
            <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" {...register('pt_exempt')} className="h-4 w-4 rounded" /> Exempt from professional tax</label>
          </div>
        </Section>

        <Section id="sec-emergency" icon={PhoneCall} title="Emergency Contact" subtitle="Who to reach in an emergency">
          <Field label="Contact Name" error={errors.emergency_contact_name?.message}>{input('emergency_contact_name')}</Field>
          <Field label="Contact Phone" error={errors.emergency_contact_phone?.message}>{input('emergency_contact_phone', { type: 'tel' })}</Field>
          <Field label="Relationship" error={errors.emergency_contact_relation?.message}>{input('emergency_contact_relation', { placeholder: 'e.g. Spouse, Parent' })}</Field>
        </Section>

        <div className="sticky bottom-4 z-10 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-white/95 px-5 py-3.5 shadow-md shadow-slate-900/5 backdrop-blur">
          <Button type="submit" icon={Check} loading={isSubmitting}>{isSubmitting ? 'Saving…' : 'Save changes'}</Button>
          <Button variant="secondary" onClick={() => navigate(-1)}>Cancel</Button>
        </div>
      </form>
      </div>
    </div>
  )
}
