import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Hash, Save } from 'lucide-react'
import { kioskAdminApi } from '@/lib/api/attendance'
import { apiError } from '@/lib/api/axios'
import { Button, Card, ErrorBanner, Field, Input, Modal } from '@/components/ui/kit'

const PIN_LENGTH = 6 // the API accepts exactly 6 digits
const onlyDigits = (v) => v.replace(/\D/g, '').slice(0, PIN_LENGTH)

/** My punch PIN for the shop punch device (Security page). */
export function MyPunchPinCard() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['my-kiosk-pin'], queryFn: () => kioskAdminApi.myPin().then((r) => r.data.data), retry: false })
  const [pin, setPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const save = useMutation({
    mutationFn: () => kioskAdminApi.setMyPin({ pin, pin_confirmation: confirmPin }),
    onSuccess: () => { setPin(''); setConfirmPin(''); qc.invalidateQueries({ queryKey: ['my-kiosk-pin'] }) },
  })
  if (!data) return null // no employee profile

  return (
    <Card className="mt-6 space-y-4">
      <div>
        <p className="flex items-center gap-2 font-semibold text-slate-900"><Hash size={16} /> Punch PIN</p>
        <p className="text-sm text-slate-500">
          For the shop punch device: type your employee code <span className="font-semibold text-slate-700">{data.employee_code}</span> and this PIN.
          {data.set ? ' A PIN is set — enter a new one to change it.' : ' You have no PIN yet.'}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="New PIN (6 digits)"><Input type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(onlyDigits(e.target.value))} /></Field>
        <Field label="Repeat PIN" error={confirmPin && confirmPin !== pin ? 'The PINs don’t match.' : undefined}>
          <Input type="password" inputMode="numeric" autoComplete="off" value={confirmPin} onChange={(e) => setConfirmPin(onlyDigits(e.target.value))} />
        </Field>
      </div>
      {save.isSuccess && <p className="text-sm text-emerald-700">Punch PIN saved.</p>}
      <ErrorBanner error={save.error} message={save.error ? apiError(save.error) : undefined} />
      <Button icon={Save} loading={save.isPending} disabled={pin.length !== PIN_LENGTH || pin !== confirmPin} onClick={() => save.mutate()}>Save PIN</Button>
    </Card>
  )
}

/** An admin sets (or clears) an employee's punch PIN, e.g. for staff without a login. */
export function SetPunchPinModal({ employee, onClose }) {
  const [pin, setPin] = useState('')
  const save = useMutation({ mutationFn: (value) => kioskAdminApi.setEmployeePin(employee.id, value) })
  return (
    <Modal title={`Punch PIN · ${employee.name}`} onClose={onClose}
      footer={<>
        <Button variant="ghost" loading={save.isPending && save.variables === null} onClick={() => save.mutate(null)}>Clear PIN</Button>
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button icon={Save} loading={save.isPending && save.variables !== null} disabled={pin.length !== PIN_LENGTH} onClick={() => save.mutate(pin)}>Set PIN</Button>
      </>}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          They punch on the shop device with employee code <span className="font-semibold text-slate-900">{employee.employee_code}</span> and this PIN.
          Tell them the PIN in person; they can change it later in the app.
        </p>
        <Field label="PIN (6 digits)"><Input inputMode="numeric" autoComplete="off" value={pin} onChange={(e) => setPin(onlyDigits(e.target.value))} autoFocus /></Field>
        {save.isSuccess && <p className="text-sm text-emerald-700">{save.data?.data?.message}</p>}
        <ErrorBanner error={save.error} message={save.error ? apiError(save.error) : undefined} />
      </div>
    </Modal>
  )
}
