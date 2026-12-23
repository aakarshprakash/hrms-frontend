import { useQuery } from '@tanstack/react-query'
import { departmentApi } from '@/lib/api/departments'
import { useAuthStore } from '@/store/authStore'
import { Card, Select, Skeleton } from '@/components/ui/kit'

/** Branch and department selects; branches are already limited to the user's scope. */
export function ScopeFilters({ filters, update }) {
  const branches = useAuthStore((s) => s.branches)
  const { data: departments } = useQuery({ queryKey: ['departments-all'], queryFn: () => departmentApi.list({ per_page: 200 }).then((r) => r.data.data ?? r.data) })
  return (
    <>
      <label className="text-xs font-medium text-slate-500">Branch
        <Select className="mt-1" value={filters.branch_id} onChange={(e) => update({ branch_id: e.target.value })}>
          <option value="">All branches</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </label>
      <label className="text-xs font-medium text-slate-500">Department
        <Select className="mt-1" value={filters.department_id} onChange={(e) => update({ department_id: e.target.value })}>
          <option value="">All departments</option>
          {(departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
      </label>
    </>
  )
}

/** The dashboard's connected KPI strip layout, for `Metric` children. */
export function KpiRow({ children }) {
  return (
    <section aria-label="Key figures" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-slate-200/80 shadow-xs ring-1 ring-slate-200/80 lg:grid-cols-5">
      {children}
    </section>
  )
}

export function Section({ title, subtitle, action, children, className }) {
  return (
    <Card className={className}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  )
}

export function Legend({ items }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
      {items.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: s.color }} />{s.label}</span>)}
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true">
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-72 w-full rounded-xl" />
      <div className="grid gap-5 lg:grid-cols-2"><Skeleton className="h-64 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>
    </div>
  )
}
