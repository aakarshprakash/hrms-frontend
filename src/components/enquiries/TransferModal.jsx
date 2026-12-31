import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ArrowRightLeft } from 'lucide-react'
import { enquiryApi } from '@/lib/api/enquiries'
import { apiError } from '@/lib/api/axios'
import { Modal, Button, Field, Select, Input, Toggle, ErrorBanner } from '@/components/ui/kit'
import { STAFF_STATUS } from '@/lib/enquiries'

/**
 * Hand enquiries to a colleague. `from` is a staff row (everything they have
 * open) or `enquiry` a single one. People who are in today are listed first.
 */
export default function TransferModal({ enquiry, from, staff, onClose, onDone }) {
  const [to, setTo] = useState('')
  const [note, setNote] = useState('')
  const [cover, setCover] = useState(!!from)   // someone away: normally only until they are back
  const ownerId = from?.id ?? enquiry.assignee?.id
  const receivers = staff.filter((p) => p.can_receive && p.id !== ownerId)
  const groups = [['In today', receivers.filter((p) => p.in_today)], ['Not in today', receivers.filter((p) => !p.in_today)]]
  const showBranch = new Set(receivers.map((p) => p.branch)).size > 1

  const transfer = useMutation({
    mutationFn: () => enquiryApi.transfer({
      ...(from ? { from_employee_id: from.id } : { enquiry_id: enquiry.id }), to_employee_id: Number(to), cover, note: note.trim() || undefined,
    }).then((r) => r.data),
    onSuccess: (res) => onDone(res.message),
  })

  return (
    <Modal title={from ? `Transfer ${from.name}’s enquiries` : `Transfer ${enquiry.customer_name}`} onClose={onClose}
      subtitle={from ? `All ${from.open} open ${from.open === 1 ? 'enquiry moves' : 'enquiries move'} to one person.` : `Now with ${enquiry.assignee?.name ?? 'nobody'}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={ArrowRightLeft} loading={transfer.isPending} disabled={!to} onClick={() => transfer.mutate()}>Transfer</Button></>}>
      <div className="space-y-4">
        <Field label="Transfer to" required htmlFor="transfer-to">
          <Select id="transfer-to" value={to} onChange={(e) => setTo(e.target.value)}>
            <option value="">Choose a colleague…</option>
            {groups.map(([label, people]) => people.length > 0 && (
              <optgroup key={label} label={label}>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {[p.name, showBranch && p.branch, !p.in_today && STAFF_STATUS[p.status][1].toLowerCase()].filter(Boolean).join(' · ')}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Note" hint="Shown in the enquiry’s history." htmlFor="transfer-note"><Input id="transfer-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. On leave until Monday" /></Field>
        <Toggle checked={cover} onChange={setCover} label="Only until they are back" description="You can give these back in one click when they return." />
        <ErrorBanner error={transfer.error} message={transfer.error ? apiError(transfer.error) : undefined} />
      </div>
    </Modal>
  )
}
