import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import {
  Layers, Plus, Pencil, Archive, ArchiveRestore, Trash2, UserPlus, UserMinus, Users, Search, Building, CheckCircle2, CalendarClock, Info,
} from 'lucide-react'
import { payrollGroupApi } from '@/lib/api/payroll'
import { employeeApi } from '@/lib/api/employees'
import { branchApi, departmentApi } from '@/lib/api/departments'
import { useRole } from '@/hooks/useRole'
import { money, monthLabel } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { GROUP_COLORS, groupColor } from '@/lib/payrollGroups'
import {
  PageHeader, Card, CardHeader, Button, IconButton, Modal, Field, Input, Textarea, Select, Toggle, StatusPill, EmptyState, ErrorBanner, Tabs,
} from '@/components/ui/kit'
import { cn } from '@/lib/utils'

/**
 * Payroll groups: split a branch's staff into groups paid in their own runs (office staff
 * monthly on the 1st, workshop on the 5th...). An employee is in at most one group.
 */
export default function PayrollGroupsPage() {
  const qc = useQueryClient()
  const { can } = useRole()
  const canManage = can('payroll.manage')
  const [branchId, setBranchId] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [editing, setEditing] = useState(null) // {} for new, group for edit
  const [deleting, setDeleting] = useState(null)
  const [notice, setNotice] = useState(null)

  const { data: branches = [] } = useQuery({ queryKey: ['branches'], queryFn: () => branchApi.list().then((r) => r.data?.data ?? []) })
  const { data, isLoading, error } = useQuery({
    queryKey: ['payroll-groups', 'page', branchId, showArchived],
    queryFn: () => payrollGroupApi.list({ branch_id: branchId || undefined, with_archived: showArchived ? 1 : undefined }).then((r) => r.data),
  })
  const groups = useMemo(() => data?.data ?? [], [data])
  const ungrouped = data?.ungrouped ?? {}
  // Fall back to the first group so the members panel is never empty when there are groups.
  const selected = groups.find((g) => g.id === selectedId) ?? groups[0] ?? null

  const invalidate = (message) => {
    qc.invalidateQueries({ queryKey: ['payroll-groups'] })
    qc.invalidateQueries({ queryKey: ['payroll-group-members'] })
    qc.invalidateQueries({ queryKey: ['employees'] })
    if (message) setNotice(message)
  }

  const archive = useMutation({
    mutationFn: (g) => payrollGroupApi.update(g.id, { is_active: !g.is_active }),
    onSuccess: (res) => invalidate(res.data?.message),
  })
  const remove = useMutation({
    mutationFn: (g) => payrollGroupApi.remove(g.id),
    onSuccess: (res) => { setDeleting(null); invalidate(res.data?.message) },
  })

  const byBranch = useMemo(() => {
    const map = new Map()
    for (const g of groups) {
      const key = g.branch_id
      if (!map.has(key)) map.set(key, { id: key, name: g.branch?.name ?? `Branch #${key}`, groups: [] })
      map.get(key).groups.push(g)
    }
    return [...map.values()]
  }, [groups])
  const ungroupedTotal = Object.values(ungrouped).reduce((s, n) => s + Number(n), 0)

  return (
    <div className="space-y-5">
      <PageHeader icon={Layers} title="Payroll groups"
        breadcrumbs={[{ label: 'Payroll', to: '/payroll' }, { label: 'Payroll runs', to: '/payroll/runs' }, { label: 'Groups' }]}
        subtitle="Pay different sets of people in their own runs: office staff and workshop, permanent and contract, or by pay date."
        actions={<>
          {branches.length > 1 && (
            <Select className="w-auto" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          )}
          {canManage && <Button icon={Plus} onClick={() => setEditing({ branch_id: branchId || (branches.length === 1 ? branches[0].id : '') })}>New group</Button>}
        </>} />

      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" /> {notice}
        </div>
      )}
      <ErrorBanner error={error ?? archive.error} />

      {isLoading ? <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div> : groups.length === 0 ? (
        <Card>
          <EmptyState icon={Layers} title={showArchived ? 'No payroll groups' : 'No payroll groups yet'}
            description="Without groups, each branch is paid in one run for everyone. Create a group when some people are paid on a different day or reviewed by someone else."
            action={canManage && <Button icon={Plus} onClick={() => setEditing({ branch_id: branchId || (branches.length === 1 ? branches[0].id : '') })}>Create the first group</Button>} />
          <HowItWorks />
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(280px,360px)_1fr]">
          <div className="space-y-4">
            {byBranch.map((b) => (
              <div key={b.id} className="space-y-2">
                {byBranch.length > 1 || branches.length > 1 ? (
                  <p className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400"><Building size={12} /> {b.name}</p>
                ) : null}
                {b.groups.map((g) => (
                  <GroupCard key={g.id} group={g} active={g.id === selected?.id} onClick={() => setSelectedId(g.id)} />
                ))}
                {Number(ungrouped[b.id] ?? 0) > 0 && (
                  <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-300 px-4 py-2.5 text-[13px] text-slate-500">
                    <Users size={14} className="shrink-0" />
                    <span><b className="text-slate-700">{ungrouped[b.id]}</b> active employee{Number(ungrouped[b.id]) === 1 ? '' : 's'} in no group: pay them in a “Not in any group” run, or add them to a group.</span>
                  </div>
                )}
              </div>
            ))}
            <div className="px-1">
              <Toggle checked={showArchived} onChange={setShowArchived} label="Show archived groups" />
            </div>
          </div>

          {selected && (
            <MembersPanel key={selected.id} group={selected} canManage={canManage}
              onEdit={() => setEditing(selected)}
              onArchive={() => archive.mutate(selected)} archiving={archive.isPending}
              onDelete={() => { remove.reset(); setDeleting(selected) }}
              onChanged={invalidate} />
          )}
        </div>
      )}

      {groups.length > 0 && ungroupedTotal === 0 && (
        <p className="flex items-center gap-1.5 text-[13px] text-slate-500"><CheckCircle2 size={14} className="text-emerald-500" /> Everyone active is in a group.</p>
      )}

      {editing && (
        <GroupModal group={editing} branches={branches} onClose={() => setEditing(null)}
          onSaved={(g, message) => { setEditing(null); setSelectedId(g.id); invalidate(message) }} />
      )}
      {deleting && (
        <ConfirmDialog danger title={`Delete ${deleting.name}?`}
          message={`Its ${deleting.employees_count} member${deleting.employees_count === 1 ? '' : 's'} will be in no group. A group that has been paid can’t be deleted: archive it instead.`}
          confirmLabel="Delete group" isPending={remove.isPending} error={remove.error}
          onConfirm={() => remove.mutate(deleting)} onCancel={() => setDeleting(null)} />
      )}
    </div>
  )
}

function HowItWorks() {
  const steps = [
    ['Create groups', 'e.g. “Office staff” and “Workshop” in the same branch.'],
    ['Add people', 'pick employees, or add a whole department at once. Someone is in one group at most.'],
    ['Run payroll per group', 'under Payroll runs → New payroll → Pay for. Each group is processed, finalized and paid on its own.'],
  ]
  return (
    <div className="grid gap-3 border-t border-slate-100 pt-5 sm:grid-cols-3">
      {steps.map(([title, text], i) => (
        <div key={title} className="flex gap-3">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">{i + 1}</span>
          <div><p className="text-sm font-semibold text-slate-800">{title}</p><p className="text-[13px] text-slate-500">{text}</p></div>
        </div>
      ))}
    </div>
  )
}

function GroupCard({ group, active, onClick }) {
  const c = groupColor(group.color)
  const run = group.latest_run
  return (
    <button onClick={onClick}
      className={cn('flex w-full items-start gap-3 rounded-xl border bg-white px-4 py-3 text-left shadow-xs transition-all',
        active ? 'border-blue-400 ring-3 ring-blue-500/10' : 'border-slate-200 hover:border-slate-300', !group.is_active && 'opacity-60')}>
      <span className={cn('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', c.dot)} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-semibold text-slate-900">{group.name}</p>
          {!group.is_active && <StatusPill status="inactive" label="Archived" />}
        </div>
        <p className="text-[13px] text-slate-500">{group.employees_count} member{group.employees_count === 1 ? '' : 's'}{group.description ? ` · ${group.description}` : ''}</p>
        {run && (
          <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-400">
            <CalendarClock size={12} /> {monthLabel(run.month, run.year)} <StatusPill status={run.status} dot={false} className="px-1.5 py-0 text-[11px]" />
            {run.net ? <span className="tabular-nums">{money(run.net)}</span> : null}
          </p>
        )}
      </div>
    </button>
  )
}

function MembersPanel({ group, canManage, onEdit, onArchive, archiving, onDelete, onChanged }) {
  const [adding, setAdding] = useState(false)
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState(() => new Set())

  const { data: members = [], isLoading } = useQuery({
    queryKey: ['payroll-group-members', group.id],
    queryFn: () => payrollGroupApi.members(group.id).then((r) => r.data?.data ?? []),
  })
  const removeMembers = useMutation({
    mutationFn: (ids) => payrollGroupApi.removeMembers(group.id, ids),
    onSuccess: (res) => { setPicked(new Set()); onChanged(res.data?.message) },
  })

  const term = search.trim().toLowerCase()
  const shown = term ? members.filter((m) => `${m.name} ${m.employee_code} ${m.department ?? ''}`.toLowerCase().includes(term)) : members
  const toggle = (id) => setPicked((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const allShownPicked = shown.length > 0 && shown.every((m) => picked.has(m.id))
  const c = groupColor(group.color)

  return (
    <Card padded={false} className="self-start">
      <CardHeader
        title={<span className="flex items-center gap-2"><span className={cn('h-2.5 w-2.5 rounded-full', c.dot)} />{group.name}</span>}
        subtitle={`${group.branch?.name ?? ''} · ${members.length} member${members.length === 1 ? '' : 's'}`}
        actions={canManage && (
          <div className="flex items-center gap-1">
            {group.is_active && <Button size="sm" icon={UserPlus} onClick={() => setAdding(true)}>Add people</Button>}
            <IconButton icon={Pencil} label="Edit group" onClick={onEdit} />
            <IconButton icon={group.is_active ? Archive : ArchiveRestore} label={group.is_active ? 'Archive group' : 'Restore group'} onClick={onArchive} disabled={archiving} />
            <IconButton icon={Trash2} label="Delete group" tone="danger" onClick={onDelete} />
          </div>
        )} className="px-5 py-4" />

      {!group.is_active && (
        <p className="mx-5 mb-3 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-slate-500">
          <Info size={14} className="mt-0.5 shrink-0" /> Archived: no new runs can be opened for this group. Its past runs and payslips are kept.
        </p>
      )}

      <div className="flex flex-col gap-2 border-y border-slate-100 px-5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-64">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-8" placeholder="Search members…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {canManage && picked.size > 0 && (
          <Button size="sm" variant="secondary" icon={UserMinus} loading={removeMembers.isPending} onClick={() => removeMembers.mutate([...picked])}>
            Remove {picked.size} from group
          </Button>
        )}
      </div>
      <ErrorBanner error={removeMembers.error} className="mx-5 mt-3" />

      {isLoading ? <div className="flex justify-center py-10"><Spinner className="h-6 w-6" /></div> : members.length === 0 ? (
        <EmptyState icon={Users} title="Nobody in this group yet"
          description="Add people one by one, or a whole department at once."
          action={canManage && group.is_active && <Button icon={UserPlus} onClick={() => setAdding(true)}>Add people</Button>} />
      ) : (
        <div className="max-h-[560px] overflow-y-auto">
          <table className="w-full text-[14px]">
            <thead className="sticky top-0 bg-slate-50/95 text-left text-xs font-medium uppercase tracking-wide text-slate-500">
              <tr>
                {canManage && (
                  <th className="w-10 px-5 py-2">
                    <input type="checkbox" className="h-4 w-4 rounded" checked={allShownPicked} aria-label="Select all"
                      onChange={() => setPicked(allShownPicked ? new Set() : new Set(shown.map((m) => m.id)))} />
                  </th>
                )}
                <th className="px-3 py-2">Employee</th>
                <th className="hidden px-3 py-2 sm:table-cell">Department</th>
                <th className="hidden px-3 py-2 md:table-cell">Designation</th>
                {canManage && <th className="w-12" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50">
                  {canManage && <td className="px-5 py-2"><input type="checkbox" className="h-4 w-4 rounded" checked={picked.has(m.id)} onChange={() => toggle(m.id)} aria-label={`Select ${m.name}`} /></td>}
                  <td className="px-3 py-2">
                    <Link to={`/employees/${m.id}`} className="font-medium text-slate-800 hover:text-blue-700">{m.name}</Link>
                    <p className="text-xs text-slate-400">{m.employee_code}</p>
                  </td>
                  <td className="hidden px-3 py-2 text-slate-600 sm:table-cell">{m.department ?? '—'}</td>
                  <td className="hidden px-3 py-2 text-slate-600 md:table-cell">{m.designation ?? '—'}</td>
                  {canManage && (
                    <td className="pr-4 text-right">
                      <IconButton icon={UserMinus} label={`Remove ${m.name}`} tone="danger" disabled={removeMembers.isPending} onClick={() => removeMembers.mutate([m.id])} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {adding && <AddMembersModal group={group} onClose={() => setAdding(false)} onDone={(m) => { setAdding(false); onChanged(m) }} />}
    </Card>
  )
}

function AddMembersModal({ group, onClose, onDone }) {
  const [mode, setMode] = useState('people')
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [only, setOnly] = useState('none') // none (in no group) | any
  const [picked, setPicked] = useState(() => new Map())
  const [departmentId, setDepartmentId] = useState('')

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 250)
    return () => clearTimeout(t)
  }, [search])

  const { data: list, isFetching } = useQuery({
    queryKey: ['employees', 'group-add', group.branch_id, debounced, only],
    queryFn: () => employeeApi.list({
      branch_id: group.branch_id, status: 'active', search: debounced || undefined, per_page: 100,
      payroll_group_id: only === 'none' ? 'none' : undefined,
    }).then((r) => r.data),
    enabled: mode === 'people',
    placeholderData: keepPreviousData,
  })
  const employees = (list?.data ?? []).filter((e) => e.payroll_group_id !== group.id)
  const total = list?.meta?.total ?? 0

  const { data: departments = [] } = useQuery({
    queryKey: ['departments', group.branch_id],
    queryFn: () => departmentApi.list({ branch_id: group.branch_id }).then((r) => r.data?.data ?? r.data ?? []),
    enabled: mode === 'department',
  })

  const add = useMutation({
    mutationFn: () => payrollGroupApi.addMembers(group.id, mode === 'department'
      ? { department_id: Number(departmentId) }
      : { employee_ids: [...picked.keys()] }),
    onSuccess: (res) => onDone(res.data?.message),
  })

  const toggle = (e) => setPicked((m) => {
    const n = new Map(m)
    n.has(e.id) ? n.delete(e.id) : n.set(e.id, e)
    return n
  })
  const movingCount = [...picked.values()].filter((e) => e.payroll_group_id).length
  const name = (e) => e.full_name ?? `${e.first_name ?? ''} ${e.last_name ?? ''}`.trim()

  return (
    <Modal size="lg" title={`Add people to ${group.name}`} subtitle={`Active employees of ${group.branch?.name ?? 'this branch'}. Someone already in another group is moved here.`} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button icon={UserPlus} loading={add.isPending} disabled={mode === 'people' ? picked.size === 0 : !departmentId} onClick={() => add.mutate()}>
          {mode === 'department' ? 'Add department' : picked.size ? `Add ${picked.size} ${picked.size === 1 ? 'person' : 'people'}` : 'Add people'}
        </Button>
      </>}>
      <div className="space-y-4">
        <Tabs variant="pills" value={mode} onChange={setMode} tabs={[{ key: 'people', label: 'Pick people' }, { key: 'department', label: 'Whole department' }]} />
        <ErrorBanner error={add.error} />

        {mode === 'people' ? (
          <>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <Input className="pl-8" autoFocus placeholder="Search by name, code, phone…" value={search} onChange={(e) => setSearch(e.target.value)} />
              </div>
              <Select className="sm:w-48" value={only} onChange={(e) => setOnly(e.target.value)}>
                <option value="none">Not in any group</option>
                <option value="any">Everyone</option>
              </Select>
            </div>
            <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200">
              {employees.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-slate-400">{isFetching ? 'Searching…' : only === 'none' && !debounced ? 'Everyone in this branch is already in a group.' : 'No employees found.'}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {employees.map((e) => (
                    <li key={e.id}>
                      <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-slate-50">
                        <input type="checkbox" className="h-4 w-4 rounded" checked={picked.has(e.id)} onChange={() => toggle(e)} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[14px] font-medium text-slate-800">{name(e)}</span>
                          <span className="block text-xs text-slate-400">{e.employee_code}{e.department?.name ? ` · ${e.department.name}` : ''}</span>
                        </span>
                        {e.payroll_group && <span className={cn('rounded-md px-1.5 py-0.5 text-[11px] font-medium ring-1 ring-inset', groupColor(e.payroll_group.color).chip)}>{e.payroll_group.name}</span>}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{total > employees.length ? `Showing ${employees.length} of ${total}: search to narrow down.` : `${employees.length} shown`}</span>
              {employees.length > 0 && (
                <button className="font-medium text-blue-700 hover:underline" onClick={() => setPicked((m) => { const n = new Map(m); employees.forEach((e) => n.set(e.id, e)); return n })}>
                  Select all shown
                </button>
              )}
            </div>
            {movingCount > 0 && <p className="text-[13px] text-amber-700">{movingCount} of them will move here from their current group.</p>}
          </>
        ) : (
          <>
            <Field label="Department" hint="Every active employee of the department in this branch joins the group (moving out of any other group).">
              <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                <option value="">Select a department…</option>
                {(Array.isArray(departments) ? departments : []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </Select>
            </Field>
          </>
        )}
      </div>
    </Modal>
  )
}

function GroupModal({ group, branches, onClose, onSaved }) {
  const isNew = !group.id
  const [form, setForm] = useState({
    name: group.name ?? '', description: group.description ?? '', color: group.color ?? 'blue',
    branch_id: group.branch_id ? String(group.branch_id) : '',
  })
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }))
  const save = useMutation({
    mutationFn: () => {
      const body = { name: form.name.trim(), description: form.description.trim() || null, color: form.color }
      return isNew ? payrollGroupApi.create({ ...body, branch_id: Number(form.branch_id) }) : payrollGroupApi.update(group.id, body)
    },
    onSuccess: (res) => onSaved(res.data?.data, res.data?.message),
  })
  const fieldError = (k) => save.error?.response?.data?.errors?.[k]?.[0]

  return (
    <Modal size="sm" title={isNew ? 'New payroll group' : `Edit ${group.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={save.isPending} disabled={!form.name.trim() || (isNew && !form.branch_id)} onClick={() => save.mutate()}>{isNew ? 'Create group' : 'Save'}</Button></>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <ErrorBanner error={save.error && !save.error.response?.data?.errors ? save.error : null} />
        {isNew && branches.length > 1 && (
          <Field label="Branch" required error={fieldError('branch_id')}>
            <Select value={form.branch_id} onChange={(e) => set('branch_id')(e.target.value)}>
              <option value="">Select a branch…</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Name" required error={fieldError('name')}>
          <Input autoFocus value={form.name} maxLength={100} placeholder="e.g. Office staff, Workshop, Drivers" onChange={(e) => set('name')(e.target.value)} />
        </Field>
        <Field label="Description" hint="Optional: when they're paid, who reviews it…" error={fieldError('description')}>
          <Textarea rows={2} maxLength={255} value={form.description} onChange={(e) => set('description')(e.target.value)} />
        </Field>
        <Field label="Colour">
          <div className="flex gap-2">
            {Object.entries(GROUP_COLORS).map(([key, c]) => (
              <button key={key} type="button" aria-label={key} onClick={() => set('color')(key)}
                className={cn('h-7 w-7 rounded-full ring-offset-2 transition', c.dot, form.color === key ? 'ring-2 ring-slate-900' : 'hover:scale-110')} />
            ))}
          </div>
        </Field>
      </form>
    </Modal>
  )
}
