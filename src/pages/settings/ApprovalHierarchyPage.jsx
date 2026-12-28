import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { GitBranch, Plus, Pencil, ArrowRight, ArrowUp, ArrowDown, X, Save } from 'lucide-react'
import { approvalApi } from '@/lib/api/leaves'
import { branchApi } from '@/lib/api/departments'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { Spinner } from '@/components/ui/Spinner'
import { money } from '@/lib/format'
import { PageHeader, Card, Button, IconButton, Select, Input, Toggle, ErrorBanner } from '@/components/ui/kit'

/** Modules with an owner sign-off limit, and what the limit is on. */
const OWNER_LIMIT_NOUN = { salary_advance: 'advances', exit: 'settlements' }

/**
 * Who approves what, per branch: leave, punch correction, overtime, salary
 * advance and incentive. Company Owner > Branch Admin > Manager > HR > Employee.
 */
export default function ApprovalHierarchyPage() {
  const activeBranchId = useAuthStore((s) => s.activeBranchId)
  const [branchId, setBranchId] = useState(activeBranchId ?? '')
  const { can } = useRole()

  const { data: branches = [] } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchApi.list().then((r) => r.data?.data ?? []),
  })
  const branch = branchId || branches[0]?.id || ''

  return (
    <div className="space-y-5">
      <PageHeader icon={GitBranch} title="Approval hierarchy"
        subtitle="Who approves each kind of request, in order, for each branch."
        actions={branches.length > 1 && (
          <Select className="w-auto" value={branch} onChange={(e) => setBranchId(Number(e.target.value))}>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        )} />
      {!branch ? <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div>
        : <Flows branchId={branch} editable={can('settings.manage')} />}
    </div>
  )
}

function Flows({ branchId, editable }) {
  const { data, isLoading } = useQuery({
    queryKey: ['approval-flows', branchId],
    queryFn: () => approvalApi.flows({ branch_id: branchId }).then((r) => r.data),
  })

  if (isLoading) return <div className="flex justify-center py-12"><Spinner className="h-7 w-7" /></div>

  return (
    <div className="space-y-3">
      <Card className="text-sm text-slate-600">
        <p>Each request goes through its steps in order. A few rules keep it from getting stuck:</p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>A step at or below the requester’s own level is skipped. When HR asks for leave, the HR step is skipped.</li>
          <li>If nobody in the branch holds a step’s role, it moves up to the next level (HR → Branch Admin → Company Owner).</li>
          <li>Nobody approves their own request or two steps of the same one. Only the Company Owner can act on a step meant for someone else.</li>
        </ul>
        {!editable && <p className="mt-2 text-slate-500">Only a Branch Admin or the Company Owner can change these.</p>}
      </Card>
      {(data?.data ?? []).map((flow) => (
        <FlowCard key={`${branchId}-${flow.module}`} flow={flow} branchId={branchId} types={data?.approver_types ?? []} editable={editable} />
      ))}
    </div>
  )
}

function FlowCard({ flow, branchId, types, editable }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [steps, setSteps] = useState(() => flow.steps.map((s) => s.approver_type))
  const [allBranches, setAllBranches] = useState(false)
  // Salary advance and exit: above this amount the Company Owner must approve too (empty = off).
  const ownerNoun = OWNER_LIMIT_NOUN[flow.module]
  const hasOwnerLimit = Boolean(ownerNoun)
  const [ownerOn, setOwnerOn] = useState(flow.owner_above_amount != null)
  const [ownerAbove, setOwnerAbove] = useState(flow.owner_above_amount ?? '')

  const save = useMutation({
    mutationFn: () => approvalApi.saveFlow(branchId, flow.module, {
      steps: steps.map((t) => ({ approver_type: t })),
      apply_to_all_branches: allBranches,
      ...(hasOwnerLimit && { owner_above_amount: ownerOn && ownerAbove !== '' ? Number(ownerAbove) : null }),
    }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['approval-flows'] }); setEditing(false) },
  })
  const move = (i, d) => setSteps((s) => { const n = [...s]; [n[i], n[i + d]] = [n[i + d], n[i]]; return n })

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">{flow.label}</p>
          {!editing && (
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {flow.steps.length === 0 ? <span className="text-sm text-slate-500">Approved automatically</span> : flow.steps.map((s, i) => (
                <span key={i} className="inline-flex items-center gap-1.5">
                  {i > 0 && <ArrowRight size={13} className="text-slate-300" />}
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{s.label}</span>
                </span>
              ))}
            </div>
          )}
          {!editing && hasOwnerLimit && flow.owner_above_amount != null && (
            <p className="mt-1.5 text-xs text-slate-500">{ownerNoun[0].toUpperCase() + ownerNoun.slice(1)} above {money(flow.owner_above_amount)} also need the Company Owner.</p>
          )}
        </div>
        {editable && !editing && <Button variant="secondary" size="sm" icon={Pencil} onClick={() => { setSteps(flow.steps.map((s) => s.approver_type)); setEditing(true) }}>Edit</Button>}
      </div>

      {editing && (
        <div className="mt-4 space-y-3">
          <ErrorBanner error={save.error} />
          {steps.length === 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">No steps: requests are approved as soon as they’re submitted.</p>}
          {steps.map((t, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-14 shrink-0 text-xs font-semibold text-slate-500">Step {i + 1}</span>
              <Select value={t} onChange={(e) => setSteps((s) => s.map((x, j) => (j === i ? e.target.value : x)))}>
                {types.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </Select>
              <IconButton icon={ArrowUp} label="Move up" disabled={i === 0} onClick={() => move(i, -1)} />
              <IconButton icon={ArrowDown} label="Move down" disabled={i === steps.length - 1} onClick={() => move(i, 1)} />
              <IconButton icon={X} label="Remove" tone="danger" onClick={() => setSteps((s) => s.filter((_, j) => j !== i))} />
            </div>
          ))}
          {steps.length < 4 && (
            <Button variant="ghost" size="sm" icon={Plus} onClick={() => setSteps((s) => [...s, s.length === 0 ? 'hr' : 'branch_admin'])}>Add step</Button>
          )}
          <p className="text-xs text-slate-500">{types.find((x) => x.value === steps[0])?.hint}</p>
          {hasOwnerLimit && (
            <div className="flex flex-wrap items-center gap-3 rounded-lg bg-slate-50 px-3 py-2.5">
              <Toggle checked={ownerOn} onChange={setOwnerOn} label={`Company Owner must also approve ${ownerNoun} above`} />
              <Input type="number" min="1" className="w-32" disabled={!ownerOn} value={ownerAbove}
                onChange={(e) => setOwnerAbove(e.target.value)} placeholder="₹ amount" aria-label="Amount above which the Company Owner approves" />
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={allBranches} onChange={(e) => setAllBranches(e.target.checked)} className="rounded border-slate-300" />
              Use for all my branches
            </label>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setEditing(false)}>Cancel</Button>
              <Button icon={Save} loading={save.isPending} onClick={() => save.mutate()}>Save</Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  )
}
