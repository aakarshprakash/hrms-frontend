import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { enquiryApi } from '@/lib/api/enquiries'
import { apiError } from '@/lib/api/axios'
import { dateLabel, money } from '@/lib/format'
import { DEAL_STAGES } from '@/lib/enquiries'
import { Button, ErrorBanner, Field, Input, StatusPill } from '@/components/ui/kit'

const EMPTY = { title: '', value: '', expected_close_on: '' }

/** The deals on one enquiry. Stages are moved on the Deals board. */
export default function DealsSection({ enquiry, open }) {
  const qc = useQueryClient()
  const [form, setForm] = useState(null)   // null, or { id?, title, value, expected_close_on }
  const save = useMutation({
    mutationFn: () => {
      const data = { title: form.title, value: Number(form.value) || 0, expected_close_on: form.expected_close_on || null }
      return form.id ? enquiryApi.updateDeal(form.id, data) : enquiryApi.addDeal(enquiry.id, data)
    },
    onSuccess: () => { setForm(null); for (const key of ['enquiry', 'enquiry-deals']) qc.invalidateQueries({ queryKey: [key] }) },
  })
  const bind = (key) => ({ id: `deal-${key}`, value: form[key], onChange: (e) => setForm((f) => ({ ...f, [key]: e.target.value })) })

  return (
    <div className="space-y-3 border-t border-slate-100 pt-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-slate-900">Deals</p>
        {open && !form && <Button size="sm" variant="secondary" icon={Plus} onClick={() => setForm(EMPTY)}>Add deal</Button>}
      </div>
      {enquiry.deals.map((d) => (
        <button key={d.id} type="button" onClick={() => setForm({ id: d.id, title: d.title, value: String(d.value), expected_close_on: d.expected_close_on ?? '' })}
          className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:bg-slate-50">
          <span className="font-medium text-slate-900">{d.title}</span><span className="text-slate-600">{money(d.value)}</span>
          {d.expected_close_on && <span className="text-xs text-slate-500">closes {dateLabel(d.expected_close_on)}</span>}
          <span className="ml-auto"><StatusPill tone={DEAL_STAGES[d.stage][0]} label={DEAL_STAGES[d.stage][1]} /></span>
        </button>
      ))}
      {form && (
        <div className="space-y-3 rounded-lg bg-slate-50 p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Deal" required htmlFor="deal-title"><Input {...bind('title')} maxLength={191} placeholder="e.g. Jupiter 125" /></Field>
            <Field label="Value (₹)" htmlFor="deal-value"><Input {...bind('value')} type="number" min="0" /></Field>
            <Field label="Expected close" htmlFor="deal-expected_close_on"><Input {...bind('expected_close_on')} type="date" /></Field>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            <Button size="sm" loading={save.isPending} disabled={!form.title.trim()} onClick={() => save.mutate()}>Save deal</Button>
          </div>
        </div>
      )}
      <ErrorBanner error={save.error} message={save.error ? apiError(save.error) : undefined} />
    </div>
  )
}
