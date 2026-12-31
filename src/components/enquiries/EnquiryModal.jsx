import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRightLeft, MessageCircle, Phone } from 'lucide-react'
import { enquiryApi } from '@/lib/api/enquiries'
import { apiError } from '@/lib/api/axios'
import { todayISO } from '@/lib/format'
import { ago } from '@/lib/care'
import { ENQUIRY_STATUS, SOURCES, whatsAppLink } from '@/lib/enquiries'
import { Spinner } from '@/components/ui/Spinner'
import DealsSection from './DealsSection'
import { Modal, Button, Field, Input, Select, Textarea, ErrorBanner, QueryError } from '@/components/ui/kit'

/** Add an enquiry (no `id`), or open one to work on it. */
export default function EnquiryModal({ id, ...props }) {
  const { data, error, refetch, isFetching } = useQuery({
    queryKey: ['enquiry', id], queryFn: () => enquiryApi.get(id).then((r) => r.data.data), enabled: !!id,
  })
  if (id && !data) {
    return (
      <Modal title="Enquiry" onClose={props.onClose} size="lg">
        {error ? <QueryError title="Couldn’t open this enquiry" onRetry={refetch} retrying={isFetching} error={error} /> : <div className="flex justify-center py-12"><Spinner className="h-6 w-6" /></div>}
      </Modal>
    )
  }
  return <EnquiryForm key={id ?? 'new'} enquiry={data} {...props} />
}

function EnquiryForm({ enquiry, staff, campaigns, canManage, myEmployeeId, branchId, onClose, onSaved, onTransfer }) {
  const [form, setForm] = useState(() => ({
    customer_name: enquiry?.customer_name ?? '', phone: enquiry?.phone ?? '', source: enquiry?.source ?? 'walk_in', campaign: enquiry?.campaign ?? '', requirement: enquiry?.requirement ?? '',
    next_follow_up_on: enquiry ? enquiry.next_follow_up_on ?? '' : todayISO(),
    ...(enquiry ? { status: enquiry.status, lost_reason: enquiry.lost_reason ?? '', note: '' } : { assigned_to: myEmployeeId ?? '' }),
  }))
  const set = (p) => setForm((f) => ({ ...f, ...p }))
  const bind = (key) => ({ id: `enquiry-${key}`, value: form[key], onChange: (e) => set({ [key]: e.target.value }) })
  const open = !enquiry || ['new', 'follow_up'].includes(form.status)

  const save = useMutation({
    mutationFn: ({ allowDuplicate = false } = {}) => {
      const data = { ...form, next_follow_up_on: open ? form.next_follow_up_on || null : null, campaign: form.campaign.trim() || null }
      if (enquiry) return enquiryApi.update(enquiry.id, data).then((r) => r.data)
      const auto = form.assigned_to === 'auto'
      return enquiryApi.create({ ...data, auto, assigned_to: auto ? null : Number(form.assigned_to) || null, branch_id: branchId || undefined, allow_duplicate: allowDuplicate }).then((r) => r.data)
    },
    onSuccess: (res) => onSaved(res.message),
  })
  const duplicate = save.error?.response?.data?.code === 'DUPLICATE_ENQUIRY'
  const incomplete = !form.customer_name.trim() || !form.phone.trim() || !form.requirement.trim()
    || (enquiry ? form.status === 'lost' && !form.lost_reason.trim() : !form.assigned_to)

  return (
    <Modal title={enquiry ? enquiry.customer_name : 'Add enquiry'} subtitle={enquiry && `With ${enquiry.assignee?.name ?? 'nobody'}${enquiry.covering_for ? `, covering for ${enquiry.covering_for}` : ''}`} onClose={onClose} size="lg"
      footer={(
        <>
          {enquiry && ['new', 'follow_up'].includes(enquiry.status) && <Button variant="secondary" icon={ArrowRightLeft} className="mr-auto" onClick={() => onTransfer(enquiry)}>Transfer</Button>}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={save.isPending} disabled={incomplete} onClick={() => save.mutate({ allowDuplicate: duplicate })}>{enquiry ? 'Save' : duplicate ? 'Add anyway' : 'Add enquiry'}</Button>
        </>
      )}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Customer name" required htmlFor="enquiry-customer_name"><Input {...bind('customer_name')} maxLength={191} /></Field>
          <Field label="Phone" required htmlFor="enquiry-phone"><Input {...bind('phone')} type="tel" maxLength={30} /></Field>
          <Field label="Source" htmlFor="enquiry-source"><Select {...bind('source')}>{Object.entries(SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
          <Field label="Campaign" htmlFor="enquiry-campaign"><Input {...bind('campaign')} maxLength={120} list="enquiry-campaigns" placeholder="Optional, e.g. Onam offer" /></Field>
          <datalist id="enquiry-campaigns">{campaigns.map((c) => <option key={c} value={c} />)}</datalist>
          {open && <Field label="Next follow-up" htmlFor="enquiry-next_follow_up_on"><Input {...bind('next_follow_up_on')} type="date" /></Field>}
          {!enquiry && canManage && (
            <Field label="Handled by" required htmlFor="enquiry-assigned_to">
              <Select {...bind('assigned_to')}>
                <option value="">Choose…</option>
                <option value="auto">Automatic (next in turn)</option>
                {staff.filter((p) => p.can_receive || p.id === myEmployeeId).map((p) => <option key={p.id} value={p.id}>{p.name}{!p.in_today && ' (not in today)'}</option>)}
              </Select>
            </Field>
          )}
          {enquiry && <Field label="Status" htmlFor="enquiry-status"><Select {...bind('status')}>{Object.entries(ENQUIRY_STATUS).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}</Select></Field>}
          {form.status === 'lost' && <Field label="Why was it lost?" required htmlFor="enquiry-lost_reason"><Input {...bind('lost_reason')} maxLength={191} placeholder="e.g. Price, bought elsewhere" /></Field>}
        </div>
        <Field label="What they want" required htmlFor="enquiry-requirement"><Textarea {...bind('requirement')} rows={3} maxLength={5000} /></Field>
        {enquiry && <Field label="Add a note" htmlFor="enquiry-note"><Textarea {...bind('note')} rows={2} maxLength={2000} placeholder="What was said on the call…" /></Field>}
        <ErrorBanner error={save.error} message={save.error ? apiError(save.error) : undefined} />

        {enquiry && (
          <DealsSection enquiry={enquiry} open={['new', 'follow_up'].includes(enquiry.status)} />
        )}
        {enquiry && (
          <div className="border-t border-slate-100 pt-4">
            <div className="mb-2 flex flex-wrap items-center gap-4">
              <p className="mr-auto text-sm font-semibold text-slate-900">History</p>
              <a href={`tel:${enquiry.phone}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline"><Phone size={14} /> Call {enquiry.phone}</a>
              <a href={whatsAppLink(enquiry.phone)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:underline"><MessageCircle size={14} /> WhatsApp</a>
            </div>
            <ul className="space-y-2">
              {enquiry.events.map((e) => (
                <li key={e.id} className="text-sm text-slate-700">
                  <p className="whitespace-pre-line">{e.body}</p>
                  <p className="text-xs text-slate-500">{e.author} · {ago(e.created_at)}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Modal>
  )
}
