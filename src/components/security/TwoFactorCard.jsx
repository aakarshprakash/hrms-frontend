import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { authApi, payloadOf } from '@/lib/api/auth'
import { useAuthStore } from '@/store/authStore'
import { Card, Button, Field, Input, Modal, ErrorBanner, StatusPill } from '@/components/ui/kit'
import RecoveryCodes from '@/components/security/RecoveryCodes'

/** Status and controls for the signed-in user's two-factor authentication. */
export default function TwoFactorCard() {
  const user = useAuthStore((s) => s.user)
  const [dialog, setDialog] = useState(null)   // 'regenerate' | 'disable'
  const enabled = !!user?.two_factor_enabled

  return (
    <Card className="mt-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-semibold text-slate-900">Two-factor authentication</p>
            <StatusPill tone={enabled ? 'green' : 'slate'} label={enabled ? 'On' : 'Off'} />
          </div>
          <p className="text-sm text-slate-500">
            {enabled ? 'Signing in asks for a code from your authenticator app.' : 'Protect your account with a code from an authenticator app.'}
            {user?.two_factor_required && ' Required by your organisation.'}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {!enabled && (
            <Link to="/security/two-factor" className="inline-flex h-9 items-center gap-2 rounded-lg bg-blue-600 px-3.5 text-sm font-medium text-white hover:bg-blue-700">
              <ShieldCheck size={16} /> Set up
            </Link>
          )}
          {enabled && <Button variant="secondary" onClick={() => setDialog('regenerate')}>Regenerate recovery codes</Button>}
          {enabled && !user?.two_factor_required && <Button variant="secondary" onClick={() => setDialog('disable')}>Disable</Button>}
        </div>
      </div>
      {dialog === 'regenerate' && <RegenerateDialog onClose={() => setDialog(null)} />}
      {dialog === 'disable' && <DisableDialog onClose={() => setDialog(null)} />}
    </Card>
  )
}

function RegenerateDialog({ onClose }) {
  const [password, setPassword] = useState('')
  const [codes, setCodes] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      setCodes(payloadOf(await authApi.twoFactorRecoveryCodes({ password })).recovery_codes ?? [])
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  // Once new codes exist the old ones are gone, so don't let a stray click lose them.
  return (
    <Modal size="sm" title="Regenerate recovery codes" onClose={codes ? undefined : onClose}
      subtitle={codes ? undefined : 'Your current recovery codes will stop working.'}>
      {codes ? <RecoveryCodes codes={codes} onDone={onClose} doneLabel="Done" /> : (
        <form onSubmit={submit} className="space-y-4">
          <ErrorBanner error={error} />
          <Field label="Password">
            <Input autoFocus type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={busy} disabled={!password}>Regenerate</Button>
          </div>
        </form>
      )}
    </Modal>
  )
}

function DisableDialog({ onClose }) {
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const [form, setForm] = useState({ password: '', code: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await authApi.twoFactorDisable(form)
      setUser({ ...user, two_factor_enabled: false })
      onClose()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal size="sm" title="Disable two-factor authentication" onClose={onClose}
      subtitle="Signing in will only need your password.">
      <form onSubmit={submit} className="space-y-4">
        <ErrorBanner error={error} />
        <Field label="Password">
          <Input autoFocus type="password" autoComplete="current-password" required value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </Field>
        <Field label="Authentication code">
          <Input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required placeholder="123456"
            className="tracking-[0.3em]" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, '') })} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="danger" loading={busy} disabled={!form.password || form.code.length !== 6}>Disable</Button>
        </div>
      </form>
    </Modal>
  )
}
