import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Copy, KeyRound, Plus, Tablet, Trash2 } from 'lucide-react'
import { kioskAdminApi } from '@/lib/api/attendance'
import { branchApi } from '@/lib/api/departments'
import { apiError } from '@/lib/api/axios'
import { dateLabel } from '@/lib/format'
import { Spinner } from '@/components/ui/Spinner'
import ConfirmDialog from '@/components/ui/ConfirmDialog'
import { Button, Card, EmptyState, ErrorBanner, Field, Input, Modal, PageHeader, Select, StatusPill, Table } from '@/components/ui/kit'

const STATE = { paired: ['green', 'In use'], waiting: ['amber', 'Waiting to pair'], expired: ['slate', 'Code expired'], revoked: ['red', 'Removed'] }

const ago = (iso) => {
  if (!iso) return 'never'
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  return mins < 2 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 1440 ? `${Math.round(mins / 60)} h ago` : dateLabel(iso)
}

/**
 * Shop punch devices: a shared phone or tablet at the counter where staff punch with their
 * employee code and PIN -- no personal phone or app needed. Add one, open the punch page on
 * the device (any browser, or the PeopleNex app → "Use as shop punch device"), enter the code.
 */
export default function KioskDevicesPage() {
  const qc = useQueryClient()
  const [adding, setAdding] = useState(false)
  const [code, setCode] = useState(null) // { device, code }
  const [confirming, setConfirming] = useState(null) // { action: 'code' | 'remove', device }
  const { data, isLoading } = useQuery({ queryKey: ['kiosk-devices'], queryFn: () => kioskAdminApi.list().then((r) => r.data.data) })
  const newCode = useMutation({ mutationFn: (d) => kioskAdminApi.newCode(d.id), onSuccess: (r) => { setConfirming(null); setCode({ device: r.data.data, code: r.data.data.pairing_code }); qc.invalidateQueries({ queryKey: ['kiosk-devices'] }) } })
  const remove = useMutation({ mutationFn: (d) => kioskAdminApi.remove(d.id), onSuccess: () => { setConfirming(null); qc.invalidateQueries({ queryKey: ['kiosk-devices'] }) } })
  const rows = (data ?? []).filter((d) => d.state !== 'revoked')

  return (
    <div className="space-y-6">
      <PageHeader icon={Tablet} title="Shop punch devices"
        subtitle="A shared phone or tablet at the counter: staff punch in and out with their employee code and a PIN — no personal phone needed."
        actions={<Button icon={Plus} onClick={() => setAdding(true)}>Add device</Button>} />

      <Card className="grid gap-4 text-sm text-slate-600 md:grid-cols-3">
        {[
          ['1. Add a device', 'Pick the branch and give it a name, e.g. “Showroom counter”. You get an 8-letter pairing code.'],
          ['2. Pair it', <>On the shop phone or tablet open <span className="font-medium text-slate-900">{window.location.origin}/kiosk</span> (or the PeopleNex app → “Use as shop punch device”) and enter the code.</>],
          ['3. Staff set a PIN', 'Each person sets a 6-digit punch PIN in the app (Me → Punch PIN) or on the web (Security). You can also set one for them on their profile.'],
        ].map(([t, d]) => <div key={t}><p className="mb-1 font-semibold text-slate-900">{t}</p><p>{d}</p></div>)}
      </Card>

      <Card padded={false}>
        {isLoading ? <div className="flex justify-center py-16"><Spinner className="h-6 w-6" /></div> : (
          <Table rows={rows}
            empty={<EmptyState icon={Tablet} title="No shop devices yet" description="Add one for each counter or gate where staff punch." />}
            columns={[
              { key: 'name', label: 'Device', render: (d) => <div><p className="font-medium text-slate-900">{d.name}</p><p className="text-xs text-slate-500">{d.branch?.name}</p></div> },
              { key: 'state', label: 'Status', render: (d) => <StatusPill tone={STATE[d.state][0]} label={STATE[d.state][1]} /> },
              { key: 'last', label: 'Last used', render: (d) => <span className="text-slate-500">{d.state === 'paired' ? ago(d.last_seen_at) : '—'}</span> },
              {
                key: 'actions', label: '', align: 'right', render: (d) => (
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="secondary" icon={KeyRound} loading={newCode.isPending && newCode.variables?.id === d.id}
                      onClick={() => (d.state === 'paired' ? setConfirming({ action: 'code', device: d }) : newCode.mutate(d))}>
                      {d.state === 'paired' ? 'Move to new phone' : 'New code'}
                    </Button>
                    <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setConfirming({ action: 'remove', device: d })}>Remove</Button>
                  </div>
                ),
              },
            ]} />
        )}
      </Card>
      <ErrorBanner error={newCode.error ?? remove.error} message={(newCode.error ?? remove.error) ? apiError(newCode.error ?? remove.error) : undefined} />

      {adding && <AddDevice onClose={() => setAdding(false)} onCreated={(device) => { setAdding(false); setCode({ device, code: device.pairing_code }) }} />}
      {code && <PairingCode {...code} onClose={() => setCode(null)} />}
      {confirming && (confirming.action === 'code'
        ? <ConfirmDialog title="Issue a new code?" message="The phone using this device now will be signed out." confirmLabel="Issue new code"
            isPending={newCode.isPending} error={newCode.error} onConfirm={() => newCode.mutate(confirming.device)} onCancel={() => setConfirming(null)} />
        : <ConfirmDialog danger title={`Remove “${confirming.device.name}”?`} message="It stops punching at once." confirmLabel="Remove"
            isPending={remove.isPending} error={remove.error} onConfirm={() => remove.mutate(confirming.device)} onCancel={() => setConfirming(null)} />)}
    </div>
  )
}

function AddDevice({ onClose, onCreated }) {
  const qc = useQueryClient()
  const { data: branches } = useQuery({ queryKey: ['branches'], queryFn: () => branchApi.list().then((r) => r.data.data ?? r.data) })
  const [form, setForm] = useState({ branch_id: '', name: '' })
  const branchId = form.branch_id || (branches?.length === 1 ? String(branches[0].id) : '')
  const save = useMutation({
    mutationFn: () => kioskAdminApi.create({ ...form, branch_id: branchId }),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['kiosk-devices'] }); onCreated(r.data.data) },
  })
  return (
    <Modal title="Add a shop punch device" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={save.isPending} disabled={!branchId || !form.name.trim()} onClick={() => save.mutate()}>Add & get code</Button></>}>
      <div className="space-y-4">
        <Field label="Branch" required hint="Only staff of this branch can punch on it.">
          <Select value={branchId} onChange={(e) => setForm({ ...form, branch_id: e.target.value })}>
            <option value="">Choose…</option>
            {(branches ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </Field>
        <Field label="Name" required><Input value={form.name} placeholder="e.g. Showroom counter" onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
        <ErrorBanner error={save.error} message={save.error ? apiError(save.error) : undefined} />
      </div>
    </Modal>
  )
}

function PairingCode({ device, code, onClose }) {
  const link = `${window.location.origin}/kiosk?code=${code}`
  const [copied, setCopied] = useState(false)
  return (
    <Modal title={`Pair “${device.name}”`} onClose={onClose} footer={<Button onClick={onClose}>Done</Button>}>
      <div className="space-y-4 text-center">
        <p className="text-sm text-slate-600">On the shop phone or tablet, open the punch page and enter this code. It works once, within 24 hours.</p>
        <p className="font-mono text-4xl font-bold tracking-[0.3em] text-slate-900">{code}</p>
        <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-left text-sm">
          <span className="min-w-0 flex-1 truncate text-slate-700">{link}</span>
          <Button size="sm" variant="secondary" icon={Copy} onClick={() => { navigator.clipboard?.writeText(link); setCopied(true) }}>{copied ? 'Copied' : 'Copy link'}</Button>
        </div>
        <p className="text-xs text-slate-500">Or in the PeopleNex app: sign-in screen → “Use as shop punch device”.</p>
      </div>
    </Modal>
  )
}
