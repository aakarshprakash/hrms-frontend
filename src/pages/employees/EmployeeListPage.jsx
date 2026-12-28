import { useQueries, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Plus, Search, LayoutGrid, List, Mail, Phone, Users, X, MapPin } from 'lucide-react'
import { employeeApi } from '@/lib/api/employees'
import { departmentApi, branchApi } from '@/lib/api/departments'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { cn } from '@/lib/utils'
import { dateLabel, todayISO } from '@/lib/format'
import { PageHeader, Card, Button, Input, Select, Table, StatusPill, EmptyState, ErrorBanner, Pagination, Avatar, Skeleton } from '@/components/ui/kit'

const STATUS_TABS = [
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
  { key: 'terminated', label: 'Exited' },
  { key: '', label: 'All' },
]
const PER_PAGE = 25

const name = (e) => `${e.first_name ?? ''} ${e.last_name ?? ''}`.trim()

/** "3 yrs 2 mo" since joining; null without a joining date or for a future one. */
function tenure(joined) {
  if (!joined) return null
  const from = new Date(joined.slice(0, 10))
  const now = new Date()
  const months = (now.getFullYear() - from.getFullYear()) * 12 + now.getMonth() - from.getMonth() - (now.getDate() < from.getDate() ? 1 : 0)
  if (Number.isNaN(months) || months < 0) return null
  if (months < 1) return 'New this month'
  const y = Math.floor(months / 12), m = months % 12
  return [y && `${y} yr${y > 1 ? 's' : ''}`, m && `${m} mo`].filter(Boolean).join(' ')
}

/** Headcount per status tab, for the current branch / department / search. */
function useStatusCounts(filters) {
  const results = useQueries({
    queries: STATUS_TABS.map((t) => ({
      queryKey: ['employee-count', t.key, filters],
      queryFn: () => employeeApi.list({ ...filters, status: t.key || undefined, fields: 'lite', per_page: 1 }).then((r) => r.data?.meta?.total ?? 0),
      staleTime: 30_000,
      placeholderData: (prev) => prev,
    })),
  })
  return Object.fromEntries(STATUS_TABS.map((t, i) => [t.key, results[i].data]))
}

/** The people directory: search, filter by branch and department, list or cards. */
export default function EmployeeListPage() {
  const navigate = useNavigate()
  const { canManageEmployees } = useRole()
  const activeBranchId = useAuthStore((s) => s.activeBranchId)

  // Filters live in the URL so coming back from a profile restores them; other screens deep-link with ?department_id= / ?branch_id=.
  const [params, setParams] = useSearchParams()
  const search = params.get('q') ?? ''
  const filterBranch = params.has('branch_id') ? params.get('branch_id') : (params.get('department_id') ? '' : activeBranchId ?? '')
  const filterDept = params.get('department_id') ?? ''
  const filterStatus = params.has('status') ? params.get('status') : 'active'
  const page = Number(params.get('page')) || 1
  const view = params.get('view') ?? 'table'
  // '' is kept for branch_id/status: it means "All", distinct from the default.
  const update = (patch) => setParams((prev) => {
    const next = new URLSearchParams(prev)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || (v === '' && !['branch_id', 'status'].includes(k))) next.delete(k)
      else next.set(k, String(v))
    }
    return next
  }, { replace: true })
  const setPage = (p) => update({ page: p === 1 ? null : p })
  const back = { listSearch: params.toString() } // lets the profile's "All Employees" return to this exact view
  const open = (e) => navigate(`/employees/${e.id}`, { state: back })
  const clearFilters = () => update({ q: null, branch_id: '', department_id: null, page: null })

  const { data: branches = [] } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchApi.list().then((r) => r.data?.data ?? []),
  })
  const { data: departments = [] } = useQuery({
    queryKey: ['departments', filterBranch],
    queryFn: () => departmentApi.list({ branch_id: filterBranch || undefined }).then((r) => r.data?.data ?? r.data ?? []),
  })
  const filters = { branch_id: filterBranch || undefined, department_id: filterDept || undefined, search: search || undefined }
  const counts = useStatusCounts(filters)
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['employees', page, filterBranch, filterDept, filterStatus, search],
    queryFn: () => employeeApi.list({ ...filters, page, per_page: PER_PAGE, status: filterStatus || undefined }).then((r) => r.data),
    placeholderData: (prev) => prev,
  })

  const employees = data?.data ?? []
  const meta = data?.meta ?? {}
  const filtered = !!(filterBranch || filterDept || search)
  const reset = (key) => (e) => update({ [key]: e.target.value, page: null })
  const branchName = branches.find((b) => String(b.id) === String(filterBranch))?.name
  const total = counts['']
  const firstRow = (meta.current_page - 1) * meta.per_page + 1

  return (
    <div>
      <PageHeader title="Employees"
        subtitle={total == null ? 'Everyone in your organisation, in one place'
          : `${total} ${total === 1 ? 'person' : 'people'}${branchName ? ` at ${branchName}` : branches.length > 1 ? ` across ${branches.length} branches` : ''}`}
        actions={canManageEmployees && <Link to="/employees/new"><Button icon={Plus}>Add employee</Button></Link>} />

      <Card padded={false} className="overflow-hidden">
        {/* Status: the primary split of the directory, with live headcounts. */}
        <div role="tablist" aria-label="Employee status" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-1 [scrollbar-width:none] sm:px-3 [&::-webkit-scrollbar]:hidden">
          {STATUS_TABS.map((t) => {
            const active = filterStatus === t.key
            return (
              <button key={t.key || 'all'} type="button" role="tab" aria-selected={active} onClick={() => update({ status: t.key, page: null })}
                className={cn('-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-2.5 py-3 text-sm sm:px-3 font-medium transition-colors',
                  active ? 'border-primary text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800')}>
                {t.label}
                <span className={cn('num min-w-6 rounded-full px-1.5 text-center text-xs font-semibold leading-5',
                  active ? 'bg-primary text-on-primary' : 'bg-slate-100 text-slate-500')}>
                  {counts[t.key] ?? '–'}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-slate-50/60 px-3 py-2.5">
          <div className="relative w-full sm:w-auto sm:min-w-56 sm:max-w-sm sm:flex-1">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <Input className="pl-9" placeholder="Search name, code, email or phone" aria-label="Search employees" value={search} onChange={reset('q')} />
          </div>
          {branches.length > 1 && (
            <Select aria-label="Branch" className="min-w-0 flex-1 sm:w-auto sm:min-w-40 sm:flex-none" value={filterBranch} onChange={(e) => update({ branch_id: e.target.value, department_id: null, page: null })}>
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          )}
          <Select aria-label="Department" className="min-w-0 flex-1 sm:w-auto sm:min-w-40 sm:flex-none" value={filterDept} onChange={reset('department_id')}>
            <option value="">All departments</option>
            {(Array.isArray(departments) ? departments : []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </Select>
          {filtered && <Button variant="ghost" size="sm" icon={X} onClick={clearFilters}>Clear filters</Button>}
          <div className="ml-auto flex rounded-lg border border-slate-200 bg-white p-0.5">
            {[['table', List, 'List view'], ['grid', LayoutGrid, 'Card view']].map(([key, Icon, label]) => (
              <button key={key} type="button" onClick={() => update({ view: key === 'table' ? null : key })} title={label} aria-label={label} aria-pressed={view === key}
                className={cn('rounded-md p-1.5 transition-colors', view === key ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-600')}>
                <Icon size={15} />
              </button>
            ))}
          </div>
        </div>

        <ErrorBanner error={error} className="m-3" />

        <div className={cn('transition-opacity', isFetching && !isLoading && 'opacity-60')}>
          {!isLoading && employees.length === 0 ? (
            <EmptyState icon={Users} title={filtered ? 'No one matches these filters' : 'No employees here yet'}
              description={filtered ? 'Change the search or clear the filters to see everyone.' : 'Add your first employee and they’ll appear in this list.'}
              action={filtered
                ? <Button variant="secondary" icon={X} onClick={clearFilters}>Clear filters</Button>
                : canManageEmployees && <Link to="/employees/new"><Button icon={Plus}>Add employee</Button></Link>} />
          ) : view === 'table' ? (
            <>
              <Table className="hidden md:block" rows={employees} loading={isLoading} onRowClick={open} columns={columns(back)} />
              {/* Phones: a stacked list instead of a sideways-scrolling table. */}
              <ul className="divide-y divide-slate-100 md:hidden">
                {isLoading
                  ? Array.from({ length: 6 }, (_, i) => <li key={i} className="px-4 py-3"><Skeleton className="h-10 w-full" /></li>)
                  : employees.map((e) => <MobileRow key={e.id} employee={e} back={back} />)}
              </ul>
            </>
          ) : (
            <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {isLoading
                ? Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-44 rounded-xl" />)
                : employees.map((e) => <EmployeeCard key={e.id} employee={e} onOpen={() => open(e)} />)}
            </div>
          )}
        </div>

        {employees.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2.5 text-sm text-slate-500">
            <span className="num">Showing {firstRow}–{firstRow + employees.length - 1} of {meta.total}</span>
            {/* Reuse the kit's Prev/Next; its own "Page x of y" line is redundant next to the range above. */}
            <div className="[&>div]:pt-0 [&>div>span]:hidden"><Pagination meta={meta} onPage={setPage} /></div>
          </div>
        )}
      </Card>
    </div>
  )
}

/** List-view columns. Links and quick actions stop the row click so they do only their own job. */
function columns(back) {
  const stop = (ev) => ev.stopPropagation()
  return [
    { key: 'name', label: 'Employee', render: (e) => (
      <div className="flex items-center gap-3">
        <Avatar name={name(e)} src={e.avatar_url} />
        <div className="min-w-0 max-w-44">
          {/* Real link so rows are reachable by keyboard; the row click stays for mouse users. */}
          <Link to={`/employees/${e.id}`} state={back} onClick={stop} className="block truncate font-medium text-slate-900 hover:text-primary">{name(e)}</Link>
          <p className="num truncate text-xs text-slate-500">{e.employee_code}<span className="2xl:hidden">{e.branch?.name ? ` · ${e.branch.name}` : ''}</span></p>
        </div>
      </div>
    ) },
    { key: 'role', label: 'Role', render: (e) => (
      <div className="min-w-0 max-w-48">
        <p className="truncate text-slate-800">{e.designation?.title ?? <span className="text-slate-400">No designation</span>}</p>
        <p className="truncate text-xs text-slate-500">{e.department?.name ?? 'No department'}</p>
      </div>
    ) },
    // Branch is the widest optional column: only on very wide screens (it's also a filter above).
    { key: 'branch', label: 'Branch', className: 'hidden 2xl:table-cell', cellClassName: 'hidden 2xl:table-cell', render: (e) => <span className="whitespace-nowrap">{e.branch?.name ?? '—'}</span> },
    { key: 'contact', label: 'Contact', render: (e) => (
      // Email and phone are links themselves: one click to write or call, no trip to the profile.
      <div className="min-w-0 max-w-56">
        {e.email
          ? <a href={`mailto:${e.email}`} onClick={stop} className="block truncate text-slate-700 hover:text-primary hover:underline">{e.email}</a>
          : <p className="text-slate-400">—</p>}
        {e.phone
          ? <a href={`tel:${e.phone}`} onClick={stop} className="num text-xs text-slate-500 hover:text-primary hover:underline">{e.phone}</a>
          : <p className="text-xs text-slate-400">—</p>}
      </div>
    ) },
    { key: 'joined', label: 'Joined', render: (e) => (
      <div className="whitespace-nowrap">
        <p className="text-slate-700">{dateLabel(e.date_of_joining)}</p>
        {tenure(e.date_of_joining) && <p className="text-xs text-slate-500">{tenure(e.date_of_joining)}</p>}
      </div>
    ) },
    { key: 'status', label: 'Status', render: (e) => <span className="flex flex-wrap gap-1"><StatusPill status={e.status} /><ExitingBadge employee={e} /></span> },  ]
}

/** One employee on a phone: who, what they do, status; the whole row opens the profile. */
function MobileRow({ employee: e, back }) {
  return (
    <li>
      <Link to={`/employees/${e.id}`} state={back} className="flex items-center gap-3 px-4 py-3 active:bg-slate-50">
        <Avatar name={name(e)} src={e.avatar_url} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-slate-900">{name(e)}</p>
          <p className="truncate text-xs text-slate-500">
            {[e.designation?.title, e.department?.name].filter(Boolean).join(' · ') || 'No designation'}
          </p>
          <p className="num truncate text-xs text-slate-400">{e.employee_code}{e.branch?.name ? ` · ${e.branch.name}` : ''}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusPill status={e.status} />
          <ExitingBadge employee={e} />
        </div>
      </Link>
    </li>
  )
}

/** Email / call shortcuts, so reaching someone doesn't need a trip to their profile. */
function QuickContact({ employee, onClick }) {
  const cls = 'inline-flex size-7 items-center justify-center rounded-md text-slate-400 hover:bg-white hover:text-primary hover:shadow-xs hover:ring-1 hover:ring-slate-200'
  return (
    <div className="ml-auto flex shrink-0 gap-0.5">
      {employee.email && <a href={`mailto:${employee.email}`} onClick={onClick} className={cls} title={`Email ${employee.first_name}`} aria-label={`Email ${name(employee)}`}><Mail size={14} /></a>}
      {employee.phone && <a href={`tel:${employee.phone}`} onClick={onClick} className={cls} title={`Call ${employee.first_name}`} aria-label={`Call ${name(employee)}`}><Phone size={14} /></a>}
    </div>
  )
}

function EmployeeCard({ employee: e, onOpen }) {
  const since = tenure(e.date_of_joining)
  return (
    <div className="group relative flex flex-col rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-slate-300">
      <div className="flex items-start gap-3">
        <Avatar name={name(e)} src={e.avatar_url} size="lg" />
        <div className="min-w-0 flex-1">
          {/* The name opens the profile; its stretched hit area makes the whole card clickable. */}
          <button type="button" onClick={onOpen} className="block w-full truncate text-left font-semibold text-slate-900 after:absolute after:inset-0 after:rounded-xl group-hover:text-primary">
            {name(e)}
          </button>
          <p className="truncate text-sm text-slate-500">{e.designation?.title ?? 'No designation'}</p>
          <div className="mt-1.5 flex flex-wrap gap-1"><StatusPill status={e.status} /><ExitingBadge employee={e} /></div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-slate-100 pt-3 text-xs">
        <div className="min-w-0"><dt className="text-slate-500">Department</dt><dd className="truncate text-slate-700">{e.department?.name ?? '—'}</dd></div>
        <div className="min-w-0"><dt className="text-slate-500">Code</dt><dd className="num truncate text-slate-700">{e.employee_code}</dd></div>
      </dl>
      <div className="relative z-10 mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2 text-xs text-slate-500">
        <MapPin size={12} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{e.branch?.name ?? '—'}{since ? ` · ${since}` : ''}</span>
        <QuickContact employee={e} onClick={(ev) => ev.stopPropagation()} />
      </div>
    </div>
  )
}

/** An active employee with a leaving date is serving notice (exit initiated). */
function ExitingBadge({ employee }) {
  if (employee.status !== 'active' || !employee.date_of_leaving) return null
  const day = employee.date_of_leaving.slice(0, 10)
  const past = day < todayISO()
  return <StatusPill tone={past ? 'red' : 'amber'} label={`${past ? 'Left' : 'Exiting on'} ${dateLabel(day, { day: 'numeric', month: 'short' })}`} />
}
