import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft, ArrowRight, Check, User, Briefcase, KeyRound, Shuffle,
  Cake, PencilLine, Mail, Copy, CheckCircle2, RefreshCw,
} from 'lucide-react'
import { employeeApi } from '@/lib/api/employees'
import { departmentApi, designationApi, branchApi, workLocationApi } from '@/lib/api/departments'
import { shiftApi } from '@/lib/api/shifts'
import { userApi } from '@/lib/api/users'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { cn } from '@/lib/utils'
import { Select, Button, IconButton, Field, Input, Toggle, ErrorBanner, fieldClass } from '@/components/ui/kit'
import { todayISO, clock12 } from '@/lib/format'

const optional = (s) => s.optional().or(z.literal(''))

const schema = z.object({
  // Step 1 — basic details (required)
  first_name: z.string().min(1, 'Required'),
  last_name: z.string().optional(),
  email: z.string().email('Valid email required'),
  employee_code: z.string().optional(), // required unless numbering is automatic (checked in goNext)
  branch_id: z.coerce.number().min(1, 'Required'),
  date_of_joining: z.string().min(1, 'Required'),
  employment_type: z.enum(['full_time', 'part_time', 'contract', 'intern']),
  // Step 2 — job details (optional)
  department_id: optional(z.coerce.number()),
  designation_id: optional(z.coerce.number()),
  reporting_manager_id: optional(z.coerce.number()),
  shift_id: optional(z.coerce.number()),
  work_location_id: optional(z.coerce.number()),
  geofence_mode: z.enum(['branch', 'anywhere']).optional(),
  // Step 3 — personal details (optional)
  phone: optional(z.string()),
  date_of_birth: optional(z.string()),
  gender: optional(z.enum(['male', 'female', 'other'])),
  marital_status: optional(z.enum(['single', 'married', 'divorced', 'widowed'])),
  // Step 4 — account & access
  create_login: z.boolean(),
  password_option: z.enum(['auto', 'manual']),
  password: optional(z.string()),
  role: optional(z.string()),
  send_welcome_email: z.boolean(),
}).superRefine((data, ctx) => {
  if (!data.create_login) return
  if (data.password_option === 'manual' && !/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(data.password ?? '')) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['password'], message: 'Use at least 8 characters, with a letter and a number.' })
  }
})

const STEPS = [
  { key: 'basic', label: 'Basic Details', icon: User, fields: ['first_name', 'last_name', 'email', 'employee_code', 'branch_id', 'date_of_joining', 'employment_type'] },
  { key: 'job', label: 'Job Details', icon: Briefcase, fields: ['department_id', 'designation_id', 'reporting_manager_id', 'shift_id', 'work_location_id', 'geofence_mode'] },
  { key: 'personal', label: 'Personal Info', icon: Cake, fields: ['phone', 'date_of_birth', 'gender', 'marital_status'] },
  { key: 'account', label: 'Account & Access', icon: KeyRound, fields: ['create_login', 'password_option', 'password', 'role', 'send_welcome_email'] },
]

// Kit inputs carry the base styling; this only adds the error ring.
const errCls = (hasError) => hasError && 'border-rose-400 ring-3 ring-rose-500/15'

export default function AddEmployeeWizard() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const myBranches = useAuthStore((s) => s.branches)
  const { can } = useRole()
  const canAssignRole = can('users.manage')

  const [step, setStep] = useState(0)
  const [result, setResult] = useState(null) // { employee, credentials } after success
  const [copied, setCopied] = useState(false)

  const {
    register, handleSubmit, watch, setValue, trigger, setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      employment_type: 'full_time',
      branch_id: activeBranchId ?? '',
      date_of_joining: todayISO(),
      create_login: true,
      password_option: 'auto',
      send_welcome_email: true,
      role: '',
    },
  })

  const values = watch()

  const { data: codeSettings } = useQuery({
    queryKey: ['employee-code-settings'],
    queryFn: () => employeeApi.codeSettings().then((r) => r.data.data),
  })
  const autoCode = !!codeSettings?.auto

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchApi.list().then((r) => r.data?.data ?? []),
  })

  // Branches from login fill the list instantly; the API list replaces them when it arrives.
  const branchList = branchesData ?? myBranches ?? []

  // The default branch is set before the options load, so the select drops it; re-apply once they arrive.
  useEffect(() => {
    const list = branchList
    const pick = list.find((b) => String(b.id) === String(activeBranchId)) ?? (list.length === 1 ? list[0] : null)
    const cur = String(values.branch_id ?? '')
    if (pick && (!cur || cur === String(pick.id))) setValue('branch_id', String(pick.id))
  }, [branchList]) // eslint-disable-line react-hooks/exhaustive-deps

  const { data: deptsData, isLoading: loadingDepts } = useQuery({
    queryKey: ['departments', String(values.branch_id ?? '')],
    queryFn: () => departmentApi.list({ branch_id: values.branch_id }).then((r) => r.data?.data ?? r.data ?? []),
    enabled: !!values.branch_id,
  })

  // The branch list is fetched once and narrowed by department here, so changing department is instant.
  const { data: branchDesigs, isLoading: loadingDesigs } = useQuery({
    queryKey: ['designations', String(values.branch_id ?? '')],
    queryFn: () => designationApi.list({ branch_id: values.branch_id }).then((r) => r.data?.data ?? []),
    enabled: !!values.branch_id,
  })
  const desigData = (branchDesigs ?? []).filter((d) => !values.department_id || String(d.department_id) === String(values.department_id))

  const { data: managersData, isLoading: loadingManagers } = useQuery({
    queryKey: ['employees', 'managers', String(values.branch_id ?? '')],
    queryFn: () => employeeApi.list({ branch_id: values.branch_id, status: 'active', per_page: 200, fields: 'lite' }).then((r) => r.data?.data ?? []),
    enabled: !!values.branch_id,
  })

  const { data: rolesData } = useQuery({
    queryKey: ['role-options'],
    queryFn: () => userApi.roles().then((r) => r.data?.options ?? (r.data?.data ?? []).map((n) => ({ name: n, label: n.replace(/_/g, ' ') }))),
    enabled: canAssignRole,
  })

  const { data: workLocations = [] } = useQuery({
    queryKey: ['work-locations', 'active'],
    queryFn: () => workLocationApi.list({ active: 1 }).then((r) => r.data.data),
  })
  const { data: shiftsData, isLoading: loadingShifts } = useQuery({
    queryKey: ['shifts', String(values.branch_id ?? '')],
    queryFn: () => shiftApi.list({ branch_id: values.branch_id }).then((r) => r.data?.data ?? r.data ?? []),
    enabled: !!values.branch_id,
  })

  const mutation = useMutation({
    mutationFn: async ({ shift_id, ...data }) => {
      const res = await employeeApi.create(data)
      const newEmployee = res.data?.data
      if (shift_id && newEmployee) {
        await shiftApi.assign(shift_id, { employee_id: newEmployee.id, effective_from: data.date_of_joining })
      }
      return res
    },
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ['employees'] })
      setResult({ employee: res.data?.data, credentials: res.data?.credentials ?? null })
    },
  })

  async function goNext() {
    let valid = await trigger(STEPS[step].fields)
    if (step === 0 && !autoCode && !values.employee_code?.trim()) {
      setError('employee_code', { message: 'Required' })
      valid = false
    }
    if (valid) setStep((s) => Math.min(s + 1, STEPS.length - 1))
  }

  function goBack() {
    setStep((s) => Math.max(s - 1, 0))
  }

  async function onSubmit(data) {
    const optionalIds = ['department_id', 'designation_id', 'reporting_manager_id', 'shift_id', 'work_location_id']
    const payload = {}
    for (const [key, value] of Object.entries(data)) {
      if (value === '' || value === undefined || Number.isNaN(value)) continue
      if (optionalIds.includes(key) && !value) continue
      if (!data.create_login && ['password_option', 'password', 'role', 'send_welcome_email'].includes(key)) continue
      payload[key] = value
    }
    await mutation.mutateAsync(payload)
  }

  function copyPassword() {
    if (!result?.credentials) return
    navigator.clipboard?.writeText(result.credentials.password)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function resetWizard() {
    setResult(null)
    setStep(0)
  }

  // ── Success screen ──────────────────────────────────
  if (result) {
    const { employee, credentials } = result
    return (
      <div className="mx-auto max-w-lg py-8 text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 text-emerald-500">
          <CheckCircle2 size={32} />
        </div>
        <h1 className="text-xl font-bold text-slate-900">
          {employee?.first_name} {employee?.last_name} has been added!
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Employee code <span className="font-mono font-semibold text-slate-700">{employee?.employee_code}</span> is ready in the directory.
        </p>

        {credentials && (
          <div className="mt-6 rounded-xl border border-primary/15 bg-primary-soft p-5 text-left">
            <div className="mb-3 flex items-center gap-2">
              <KeyRound size={15} className="text-primary" />
              <p className="text-sm font-bold text-slate-800">Login Credentials</p>
            </div>
            <div className="space-y-2.5">
              <div className="rounded-xl bg-white px-3.5 py-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</p>
                <p className="text-xs font-medium text-slate-800">{credentials.email}</p>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-white px-3.5 py-2.5">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Temporary Password</p>
                  <p className="font-mono text-sm font-semibold text-slate-800">{credentials.password}</p>
                </div>
                <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copyPassword}>{copied ? 'Copied' : 'Copy'}</Button>
              </div>
            </div>

            <div className={cn(
              'mt-3 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs',
              credentials.email_sent ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
            )}>
              <Mail size={14} className="shrink-0" />
              {credentials.email_sent
                ? `Emailing ${credentials.email} now. If it doesn’t arrive in a few minutes, share the password yourself.`
                : 'No email was sent. Please share these credentials securely.'}
            </div>
          </div>
        )}

        <div className="mt-7 flex justify-center gap-3">
          <Button variant="secondary" icon={RefreshCw} onClick={resetWizard}>Add another</Button>
          <Button onClick={() => navigate(`/employees/${employee.id}`)}>View profile <ArrowRight size={16} aria-hidden="true" /></Button>
        </div>
      </div>
    )
  }

  const current = STEPS[step]

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex items-center gap-3">
        <IconButton icon={ArrowLeft} label="Back" onClick={() => navigate(-1)} />
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Add Employee</h1>
          <p className="text-sm text-slate-500">A few quick steps — only the essentials are required.</p>
        </div>
      </div>

      {/* Stepper */}
      <div className="mb-6 flex items-center">
        {STEPS.map((s, i) => (
          <div key={s.key} className="flex flex-1 items-center last:flex-none">
            <div className="flex flex-col items-center gap-1.5">
              <div className={cn(
                'flex h-9 w-9 items-center justify-center rounded-full border-2 text-sm font-bold transition-all',
                i < step ? 'border-primary bg-primary text-white' :
                i === step ? 'border-primary bg-white text-primary' :
                'border-slate-200 bg-white text-slate-300'
              )}>
                {i < step ? <Check size={15} /> : i + 1}
              </div>
              <span className={cn('hidden text-xs font-medium sm:block', i === step ? 'text-primary' : 'text-slate-500')}>
                {s.label}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={cn('mx-1.5 h-0.5 flex-1 rounded-full transition-colors', i < step ? 'bg-primary' : 'bg-slate-200')} />
            )}
          </div>
        ))}
      </div>

      {/* Enter in a field before the last step means Next, never Create. */}
      <form onSubmit={step < STEPS.length - 1 ? (e) => { e.preventDefault(); goNext() } : handleSubmit(onSubmit)}>
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <current.icon size={16} />
            </div>
            <h2 className="text-base font-bold text-slate-900">{current.label}</h2>
          </div>

          <ErrorBanner error={mutation.error} className="mb-4" />

          {/* Step 1 — Basic Details */}
          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First Name" error={errors.first_name?.message} required>
                <Input {...register('first_name')} className={errCls(errors.first_name)} />
              </Field>
              <Field label="Last Name" error={errors.last_name?.message}>
                <Input {...register('last_name')} className={errCls(errors.last_name)} />
              </Field>
              <Field label="Work Email" error={errors.email?.message} required className="sm:col-span-2">
                <Input type="email" {...register('email')} className={errCls(errors.email)} placeholder="name@company.com" />
              </Field>
              <Field label="Employee Code" error={errors.employee_code?.message} required={!autoCode}
                hint={autoCode ? 'Leave blank to use the next code, or type one to override.' : undefined}>
                <Input {...register('employee_code')} className={errCls(errors.employee_code)}
                  placeholder={autoCode ? `Automatic — ${codeSettings.next}` : 'e.g. EMP010'} />
              </Field>
              <Field label="Date of Joining" error={errors.date_of_joining?.message} required>
                <Input type="date" {...register('date_of_joining')} className={errCls(errors.date_of_joining)} />
              </Field>
              <Field label="Branch" error={errors.branch_id?.message} required>
                {branchList.length === 1 ? (
                  <>
                    <input type="hidden" {...register('branch_id')} />
                    <div className={cn(fieldClass, 'flex h-9 items-center bg-slate-50 text-slate-700')}>{branchList[0].name}</div>
                  </>
                ) : (
                  <Select {...register('branch_id')} className={errCls(errors.branch_id)}>
                    <option value="">Select branch</option>
                    {branchList.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Employment Type" error={errors.employment_type?.message} required>
                <Select {...register('employment_type')} className={errCls(errors.employment_type)}>
                  <option value="full_time">Full Time</option>
                  <option value="part_time">Part Time</option>
                  <option value="contract">Contract</option>
                  <option value="intern">Intern</option>
                </Select>
              </Field>
            </div>
          )}

          {/* Step 2 — Job Details */}
          {step === 1 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-500">All optional — you can fill these in later from the employee profile.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Department">
                  <Select {...register('department_id')} loading={loadingDepts}>
                    <option value="">Select department</option>
                    {(Array.isArray(deptsData) ? deptsData : []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </Select>
                </Field>
                <Field label="Designation">
                  <Select {...register('designation_id')} loading={loadingDesigs}>
                    <option value="">Select designation</option>
                    {(Array.isArray(desigData) ? desigData : []).map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                  </Select>
                </Field>
                <Field label="Reporting Manager">
                  <Select {...register('reporting_manager_id')} loading={loadingManagers}>
                    <option value="">None</option>
                    {(Array.isArray(managersData) ? managersData : []).map((m) => (
                      <option key={m.id} value={m.id}>{m.first_name} {m.last_name} ({m.employee_code})</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Shift">
                  <Select {...register('shift_id')} loading={loadingShifts}>
                    <option value="">No shift assigned</option>
                    {(Array.isArray(shiftsData) ? shiftsData : []).map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({clock12(s.start_time)} – {clock12(s.end_time)})</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Work Location">
                  <Select {...register('work_location_id')}>
                    <option value="">{workLocations.length ? 'Not set' : 'Add locations under Organisation → Work Locations'}</option>
                    {workLocations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </Select>
                </Field>
                <Field label="Geo-fencing">
                  <Select {...register('geofence_mode')}>
                    <option value="branch">On — punch only at branch sites</option>
                    <option value="anywhere">Off — can punch anywhere (sales, travelling)</option>
                  </Select>
                </Field>
              </div>
            </div>
          )}

          {/* Step 3 — Personal Info */}
          {step === 2 && (
            <div className="space-y-4">
              <p className="text-sm text-slate-500">Optional.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Phone">
                  <Input type="tel" {...register('phone')} />
                </Field>
                <Field label="Date of Birth" error={errors.date_of_birth?.message}>
                  <Input type="date" {...register('date_of_birth')} className={errCls(errors.date_of_birth)} />
                </Field>
                <Field label="Gender">
                  <Select {...register('gender')}>
                    <option value="">Select</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </Select>
                </Field>
                <Field label="Marital Status">
                  <Select {...register('marital_status')}>
                    <option value="">Select</option>
                    <option value="single">Single</option>
                    <option value="married">Married</option>
                    <option value="divorced">Divorced</option>
                    <option value="widowed">Widowed</option>
                  </Select>
                </Field>
              </div>
            </div>
          )}

          {/* Step 4 — Account & Access */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 px-4 py-3.5">
                <Toggle checked={values.create_login} onChange={(v) => setValue('create_login', v, { shouldValidate: true })}
                  label="Create a login for this employee" description="Lets them sign in to view attendance, apply for leave, download payslips." />
              </div>

              {values.create_login && (
                <>
                  <div>
                    <p className="mb-2 text-sm font-semibold text-slate-700">Password</p>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <OptionCard
                        icon={Shuffle}
                        title="Auto-generate"
                        desc="Random secure password"
                        active={values.password_option === 'auto'}
                        onClick={() => setValue('password_option', 'auto', { shouldValidate: true })}
                      />
                      <OptionCard
                        icon={PencilLine}
                        title="Set manually"
                        desc="Choose it yourself"
                        active={values.password_option === 'manual'}
                        onClick={() => setValue('password_option', 'manual', { shouldValidate: true })}
                      />
                    </div>
                    {values.password_option === 'manual' && (
                      <Field error={errors.password?.message} className="mt-3">
                        <Input type="text" {...register('password')} className={errCls(errors.password)}
                          placeholder="At least 8 characters, with a letter and a number" />
                      </Field>
                    )}
                  </div>

                  {canAssignRole && (
                    <Field label="Role">
                      <Select {...register('role')}>
                        <option value="">Employee (default)</option>
                        {(rolesData ?? []).map((r) => (
                          <option key={r.name} value={r.name}>{r.label}</option>
                        ))}
                      </Select>
                    </Field>
                  )}

                  <div className="rounded-xl border border-slate-200 px-4 py-3.5">
                    <Toggle checked={values.send_welcome_email} onChange={(v) => setValue('send_welcome_email', v)}
                      label="Email credentials to the employee" description="Sends the login email and password automatically." />
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Navigation */}
        <div className="mt-5 flex justify-between">
          <Button variant="secondary" onClick={step === 0 ? () => navigate(-1) : goBack}>{step === 0 ? 'Cancel' : 'Back'}</Button>
          {/* Distinct keys: otherwise React reuses the Next <button> and flips it to type=submit mid-click, creating the employee at step 3. */}
          {step < STEPS.length - 1 ? (
            <Button key="next" onClick={goNext}>Next <ArrowRight size={16} aria-hidden="true" /></Button>
          ) : (
            <Button key="submit" type="submit" icon={Check} loading={mutation.isPending}>{mutation.isPending ? 'Creating…' : 'Create employee'}</Button>
          )}
        </div>
      </form>
    </div>
  )
}

function OptionCard({ icon: Icon, title, desc, active, disabled, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={cn(
        'rounded-xl border-2 p-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50',
        active ? 'border-primary bg-primary-soft' : 'border-slate-200 hover:border-slate-300'
      )}>
      <Icon size={16} className={active ? 'text-primary' : 'text-slate-400'} />
      <p className="mt-1.5 text-sm font-semibold text-slate-800">{title}</p>
      <p className="text-xs leading-snug text-slate-500">{desc}</p>
    </button>
  )
}
