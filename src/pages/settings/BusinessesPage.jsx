import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Landmark, Plus, Pencil, Trash2, Building2 } from 'lucide-react'
import { businessApi } from '@/lib/api/departments'
import { refreshSession } from '@/lib/session'
import { PageHeader, Card, Button, IconButton, Modal, Field, Input, EmptyState, ErrorBanner, Table } from '@/components/ui/kit'

// Same formats the API enforces (PAN like the employee PAN rule, IFSC like the employee IFSC rule).
const RULES = {
  pan: [/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'PAN looks like ABCDE1234F'],
  tan: [/^[A-Z]{4}[0-9]{5}[A-Z]$/, 'TAN looks like ABCD12345E'],
  pf_establishment_code: [/^[A-Z]{5}[0-9]{7}([0-9]{3})?$/, 'PF code looks like KRKCH0012345 (optional 3-digit extension)'],
  esi_employer_code: [/^[0-9]{17}$/, 'ESI employer code is 17 digits'],
  gstin: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/, 'GSTIN is 15 characters, like 32ABCDE1234F1Z5'],
  bank_ifsc: [/^[A-Z]{4}0[A-Z0-9]{6}$/, 'IFSC looks like SBIN0001234'],
  salary_debit_account: [/^[0-9]{6,20}$/, 'Account number is 6 to 20 digits'],
}
const FIELDS = ['name', 'legal_name', 'pan', 'tan', 'pf_establishment_code', 'esi_employer_code', 'pt_registration', 'gstin',
  'address_line1', 'address_line2', 'city', 'state', 'postal_code', 'salary_debit_account', 'bank_name', 'bank_ifsc']
const UPPER = ['pan', 'tan', 'gstin', 'bank_ifsc', 'pf_establishment_code']

/** Normalise as the API does: upper-case codes, PF/ESI without spaces or slashes. */
function normalise(key, value) {
  const v = UPPER.includes(key) ? value.toUpperCase() : value
  return key === 'pf_establishment_code' || key === 'esi_employer_code' ? v.replace(/[\s/-]+/g, '').toUpperCase() : v
}

function errorsFor(form) {
  return Object.fromEntries(Object.entries(RULES)
    .filter(([k, [re]]) => form[k] && !re.test(normalise(k, form[k])))
    .map(([k, [, msg]]) => [k, msg]))
}

function BusinessModal({ business, onClose, onSaved }) {
  const [form, setForm] = useState(() => Object.fromEntries(FIELDS.map((k) => [k, business?.[k] ?? ''])))
  const [touched, setTouched] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const errors = touched ? errorsFor(form) : {}

  const save = useMutation({
    mutationFn: () => {
      const body = Object.fromEntries(FIELDS.map((k) => [k, form[k] ? normalise(k, form[k].trim()) : null]))
      return business ? businessApi.update(business.id, body) : businessApi.create(body)
    },
    onSuccess: onSaved,
  })
  const submit = (e) => {
    e.preventDefault()
    setTouched(true)
    if (Object.keys(errorsFor(form)).length === 0) save.mutate()
  }
  const text = (key, label, props = {}) => (
    <Field label={label} error={errors[key]} required={props.required}>
      <Input value={form[key]} onChange={set(key)} {...props} />
    </Field>
  )

  return (
    <Modal size="lg" title={business ? `Edit ${business.name}` : 'New business'}
      subtitle="A separate legal entity in your group, with its own registrations and salary account."
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="business-form" loading={save.isPending}>{business ? 'Save changes' : 'Create business'}</Button></>}>
      <form id="business-form" className="space-y-5" onSubmit={submit} noValidate>
        <ErrorBanner error={save.error} />
        <div className="grid gap-4 sm:grid-cols-2">
          {text('name', 'Business name', { required: true, autoFocus: true, placeholder: 'e.g. Legacy Motors' })}
          {text('legal_name', 'Legal name', { placeholder: 'As registered, e.g. Legacy Motors Pvt Ltd' })}
        </div>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-slate-700">Statutory registrations</legend>
          <p className="mb-3 text-xs text-slate-500">Left blank, a field falls back to the organisation profile.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {text('pan', 'PAN', { placeholder: 'ABCDE1234F' })}
            {text('tan', 'TAN', { placeholder: 'ABCD12345E' })}
            {text('pf_establishment_code', 'PF establishment code', { placeholder: 'KRKCH0012345000' })}
            {text('esi_employer_code', 'ESI employer code', { inputMode: 'numeric', placeholder: '17 digits' })}
            {text('pt_registration', 'PT registration')}
            {text('gstin', 'GSTIN (optional)')}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-3 text-xs font-semibold text-slate-700">Registered address</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {text('address_line1', 'Address line 1')}
            {text('address_line2', 'Address line 2')}
            {text('city', 'City')}
            {text('state', 'State')}
            {text('postal_code', 'PIN code', { inputMode: 'numeric' })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold text-slate-700">Salary bank account</legend>
          <p className="mb-3 text-xs text-slate-500">Used on the bank sheet for branches that don't set their own salary debit account.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {text('salary_debit_account', 'Account number', { inputMode: 'numeric' })}
            {text('bank_name', 'Bank')}
            {text('bank_ifsc', 'IFSC', { placeholder: 'SBIN0001234' })}
          </div>
        </fieldset>
      </form>
    </Modal>
  )
}

/** Settings → Businesses: the group's legal entities and their registrations. */
export default function BusinessesPage() {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(null) // null | 'new' | business
  const [deleting, setDeleting] = useState(null)

  const { data: businesses = [], isLoading } = useQuery({
    queryKey: ['businesses'],
    queryFn: () => businessApi.list().then((r) => r.data?.data ?? []),
  })
  const changed = () => {
    qc.invalidateQueries({ queryKey: ['businesses'] })
    refreshSession().catch(() => {}) // the header picker lists businesses from the session
  }
  const remove = useMutation({
    mutationFn: (id) => businessApi.remove(id),
    onSuccess: () => { changed(); setDeleting(null) },
  })

  const columns = [
    { key: 'name', label: 'Business', render: (b) => (
      <div><p className="font-medium text-slate-900">{b.name}</p>{b.legal_name && b.legal_name !== b.name && <p className="text-xs text-slate-500">{b.legal_name}</p>}</div>
    ) },
    { key: 'pan', label: 'PAN', render: (b) => b.pan ?? '—' },
    { key: 'tan', label: 'TAN', render: (b) => b.tan ?? '—' },
    { key: 'pf', label: 'PF code', render: (b) => b.pf_establishment_code ?? '—' },
    { key: 'esi', label: 'ESI code', render: (b) => b.esi_employer_code ?? '—' },
    { key: 'branches', label: 'Branches', align: 'right', render: (b) => b.branches_count ?? 0 },
    { key: 'actions', label: '', align: 'right', render: (b) => (
      <div className="flex justify-end gap-0.5">
        <IconButton icon={Pencil} label="Edit" tone="primary" onClick={() => setEditing(b)} />
        <IconButton icon={Trash2} label="Delete" tone="danger" onClick={() => setDeleting(b)} />
      </div>
    ) },
  ]

  return (
    <div>
      <PageHeader icon={Landmark} title="Businesses"
        subtitle="Legal entities in your group. Each branch belongs to one; its registrations go on that branch's payslips, returns and bank files."
        actions={<Button icon={Plus} onClick={() => setEditing('new')}>Add business</Button>} />

      <Card padded={false}>
        <Table columns={columns} rows={businesses} loading={isLoading}
          empty={<EmptyState icon={Building2} title="No businesses yet" description="Branches use the organisation profile until you add one." action={<Button icon={Plus} onClick={() => setEditing('new')}>Add business</Button>} />} />
      </Card>
      <p className="mt-3 text-xs text-slate-500">To move a branch to a business, edit the branch in Settings → Branches.</p>

      {editing && (
        <BusinessModal business={editing === 'new' ? null : editing} onClose={() => setEditing(null)}
          onSaved={() => { changed(); setEditing(null) }} />
      )}

      {deleting && (
        <Modal title="Delete business" size="sm" onClose={() => { setDeleting(null); remove.reset() }}
          footer={<>
            <Button variant="secondary" onClick={() => { setDeleting(null); remove.reset() }}>Cancel</Button>
            <Button variant="danger" icon={Trash2} loading={remove.isPending} onClick={() => remove.mutate(deleting.id)}>Delete</Button>
          </>}>
          <ErrorBanner error={remove.error} className="mb-3" />
          <p className="text-sm text-slate-600">
            Delete <strong className="text-slate-900">{deleting.name}</strong>?
            {deleting.branches_count > 0 && ` It still has ${deleting.branches_count} branch${deleting.branches_count === 1 ? '' : 'es'} — move them to another business first.`}
          </p>
        </Modal>
      )}
    </div>
  )
}
