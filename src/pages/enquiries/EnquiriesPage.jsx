import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import { ArrowRightLeft, FileSpreadsheet, PhoneIncoming, Plus, Search, Undo2, Upload, UserCheck, UserX } from 'lucide-react'
import { enquiryApi } from '@/lib/api/enquiries'
import { apiError } from '@/lib/api/axios'
import { saveBlob } from '@/lib/api/payroll'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { dateLabel } from '@/lib/format'
import { ENQUIRY_STATUS, SOURCES, STAFF_STATUS } from '@/lib/enquiries'
import EnquiryModal from '@/components/enquiries/EnquiryModal'
import TransferModal from '@/components/enquiries/TransferModal'
import ImportModal from '@/components/enquiries/ImportModal'
import EnquiryPerformance from '@/components/enquiries/EnquiryPerformance'
import EnquiryReport from '@/components/enquiries/EnquiryReport'
import { DealBoard, LeadBoard } from '@/components/enquiries/EnquiryBoard'
import { PageHeader, Card, CardHeader, Button, Table, StatusPill, EmptyState, Pagination, Input, Select, Tabs, ErrorBanner, QueryError } from '@/components/ui/kit'

const VIEWS = [{ key: 'list', label: 'List' }, { key: 'board', label: 'Board' }, { key: 'deals', label: 'Deals' }, { key: 'performance', label: 'Performance' }]

/** Customer enquiries, and handing over those of people who aren't in today. */
export default function EnquiriesPage() {
  const qc = useQueryClient()
  const { can, user } = useRole()
  const canManage = can('enquiries.manage')
  const branchId = useAuthStore((s) => s.activeBranchId)
  const [query, setQuery] = useSearchParams()   // reminders link to ?status=due
  const view = query.get('view') ?? 'list'
  const onWork = ['list', 'board', 'deals'].includes(view)
  const [filters, setFilters] = useState({ status: query.get('status') ?? 'open', search: '', assigned_to: '', campaign: '', page: 1 })
  const [importing, setImporting] = useState(false)
  const [editing, setEditing] = useState(null)     // 'new' or an enquiry id
  const [transfer, setTransfer] = useState(null)   // { enquiry } or { from }
  const [message, setMessage] = useState('')
  const set = (p) => setFilters((f) => ({ ...f, page: 1, ...p }))

  const { status, page, ...rest } = filters
  // The board has its own status columns; the list and the export share every filter.
  const boardParams = { ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v)), branch_id: branchId || undefined }
  const listParams = { ...boardParams, ...(status === 'due' ? { due: 1 } : status && { status }) }
  const params = { ...listParams, page }
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['enquiries', params], queryFn: () => enquiryApi.list(params).then((r) => r.data), placeholderData: keepPreviousData, enabled: view === 'list',
  })
  const { data: campaigns = [] } = useQuery({ queryKey: ['enquiry-campaigns'], queryFn: () => enquiryApi.campaigns().then((r) => r.data.data) })
  // Attendance moves through the day, so "who is in" is re-read every few minutes.
  const { data: staff = [], error: staffError, refetch: reloadStaff, isFetching: staffLoading } = useQuery({
    queryKey: ['enquiry-staff'], queryFn: () => enquiryApi.staff().then((r) => r.data.data), refetchInterval: 5 * 60_000,
  })
  const away = canManage ? staff.filter((p) => !p.in_today && p.open > 0) : []

  const back = canManage ? staff.filter((p) => p.in_today && p.can_receive && p.covered > 0) : []

  const refresh = () => {
    for (const key of ['enquiries', 'enquiry', 'enquiry-staff', 'enquiry-deals', 'enquiry-campaigns', 'enquiry-report', 'enquiry-performance']) qc.invalidateQueries({ queryKey: [key] })
  }
  const done = (text) => {
    setEditing(null)
    setTransfer(null)
    setMessage(text)
    refresh()
  }
  const giveBack = useMutation({ mutationFn: (id) => enquiryApi.giveBack(id).then((r) => r.data), onSuccess: (r) => done(r.message) })
  const exporter = useMutation({
    // A failed download comes back as a blob, so read the server's message out of it.
    mutationFn: () => enquiryApi.export(listParams).then((r) => saveBlob(r.data, 'enquiries.xlsx')).catch(async (e) => {
      const body = e.response?.data
      throw body instanceof Blob ? Object.assign(e, { response: { ...e.response, data: JSON.parse(await body.text()) } }) : e
    }),
  })
  const problem = giveBack.error ?? exporter.error

  return (
    <div className="space-y-6">
      <PageHeader icon={PhoneIncoming} title="Enquiries" subtitle="Customer enquiries and their follow-ups. When someone is away, pass theirs to a colleague."
        actions={(
          <>
            {canManage && <Button variant="secondary" icon={Upload} onClick={() => setImporting(true)}>Import</Button>}
            {canManage && view === 'list' && <Button variant="secondary" icon={FileSpreadsheet} loading={exporter.isPending} onClick={() => exporter.mutate()}>Excel</Button>}
            <Button icon={Plus} onClick={() => setEditing('new')}>Add enquiry</Button>
          </>
        )} />
      <Tabs value={view} onChange={(key) => setQuery(key === 'list' ? {} : { view: key }, { replace: true })} tabs={canManage ? [...VIEWS, { key: 'report', label: 'Report' }] : VIEWS} />

      {message && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{message}</p>}
      <ErrorBanner error={problem} message={problem ? apiError(problem) : undefined} />
      {staffError && <Card><QueryError title="Couldn’t check who is in today" onRetry={reloadStaff} retrying={staffLoading} error={staffError} /></Card>}

      {onWork && back.length > 0 && (
        <Card padded={false}>
          <CardHeader icon={UserCheck} title="Back in today" subtitle="Colleagues covered these enquiries while they were away." />
          <ul className="divide-y divide-slate-100">
            {back.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className="font-medium text-slate-900">{p.name}</span>
                <span className="text-slate-600">{p.covered} with colleagues</span>
                <Button size="sm" variant="secondary" icon={Undo2} className="ml-auto" disabled={giveBack.isPending} loading={giveBack.isPending && giveBack.variables === p.id} onClick={() => giveBack.mutate(p.id)}>Give back</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {onWork && away.length > 0 && (
        <Card padded={false}>
          <CardHeader icon={UserX} title="Not in today, with open enquiries" subtitle="From today’s attendance and approved leave." />
          <ul className="divide-y divide-slate-100">
            {away.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <span className="font-medium text-slate-900">{p.name}</span>
                <StatusPill tone={STAFF_STATUS[p.status][0]} label={STAFF_STATUS[p.status][1]} />
                <button type="button" className="text-blue-600 hover:underline" onClick={() => set({ status: 'open', assigned_to: String(p.id), search: '' })}>{p.open} open</button>
                <Button size="sm" variant="secondary" icon={ArrowRightLeft} className="ml-auto" onClick={() => setTransfer({ from: p })}>Transfer all</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {view === 'performance' && <EnquiryPerformance branchId={branchId} canManage={canManage} />}
      {view === 'report' && canManage && <EnquiryReport branchId={branchId} />}
      {onWork && <Card padded={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
          {view === 'deals' ? <p className="mr-auto text-sm text-slate-600">Open an enquiry to add a deal. Drag deals between stages.</p> : <div className="relative mr-auto">
            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input className="w-60 pl-8" aria-label="Search enquiries" placeholder="Name, phone or requirement…" value={filters.search} onChange={(e) => set({ search: e.target.value })} />
          </div>}
          {view === 'list' && <Select className="w-auto" aria-label="Status" value={filters.status} onChange={(e) => set({ status: e.target.value })}>
            <option value="open">Open{data && ` (${data.meta.open})`}</option>
            <option value="due">Follow-up due{data && ` (${data.meta.due})`}</option>
            {Object.entries(ENQUIRY_STATUS).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}
            <option value="">All</option>
          </Select>}
          {view !== 'deals' && campaigns.length > 0 && (
            <Select className="w-auto" aria-label="Campaign" value={filters.campaign} onChange={(e) => set({ campaign: e.target.value })}>
              <option value="">All campaigns</option>
              {campaigns.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          )}
          {canManage && (
            <Select className="w-auto" aria-label="Handled by" value={filters.assigned_to} onChange={(e) => set({ assigned_to: e.target.value })}>
              <option value="">Everyone</option>
              {staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          )}
        </div>
        {view === 'board' && <LeadBoard params={boardParams} onOpen={setEditing} onMoved={done} />}
        {view === 'deals' && <DealBoard params={{ assigned_to: boardParams.assigned_to, branch_id: boardParams.branch_id }} onOpen={setEditing} onMoved={done} />}
        {view === 'list' && (error && !data ? <QueryError title="Couldn’t load enquiries" onRetry={refetch} retrying={isFetching} error={error} /> : (
          <Table loading={isLoading} rows={data?.data ?? []} onRowClick={(e) => setEditing(e.id)}
            empty={<EmptyState icon={PhoneIncoming} title="No enquiries here" description="Add one, or change the filters above." />}
            columns={[
              { key: 'customer_name', label: 'Customer', render: (e) => <div><p className="font-medium text-slate-900">{e.customer_name}</p><p className="text-xs text-slate-500">{e.phone} · {SOURCES[e.source]}</p></div> },
              { key: 'requirement', label: 'Wants', render: (e) => <span className="line-clamp-2 max-w-sm">{e.requirement}</span> },
              { key: 'status', label: 'Status', render: (e) => <StatusPill tone={ENQUIRY_STATUS[e.status][0]} label={ENQUIRY_STATUS[e.status][1]} /> },
              { key: 'next_follow_up_on', label: 'Follow-up', render: (e) => (e.next_follow_up_on
                ? <span className={e.overdue ? 'font-medium text-red-600' : undefined}>{dateLabel(e.next_follow_up_on)}{e.overdue && ' · overdue'}</span> : '—') },
              ...(canManage ? [{ key: 'assignee', label: 'With', render: (e) => <div>{e.assignee?.name ?? 'Nobody'}{e.covering_for && <p className="text-xs text-slate-500">for {e.covering_for}</p>}</div> }] : []),
            ]} />
        ))}
        {view === 'list' && <div className="px-4 pb-4"><Pagination meta={data?.meta} onPage={(p) => setFilters((f) => ({ ...f, page: p }))} /></div>}
      </Card>}

      {editing && !transfer && (
        <EnquiryModal id={editing === 'new' ? undefined : editing} staff={staff} campaigns={campaigns} canManage={canManage} myEmployeeId={user?.employee_id} branchId={branchId}
          onClose={() => setEditing(null)} onSaved={done} onTransfer={(enquiry) => setTransfer({ enquiry })} />
      )}
      {importing && <ImportModal branchId={branchId} onClose={() => setImporting(false)} onImported={refresh} />}
      {transfer && <TransferModal {...transfer} staff={staff} onClose={() => setTransfer(null)} onDone={done} />}
    </div>
  )
}
