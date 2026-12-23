import { useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { useStepUpStore, confirmStepUp, cancelStepUp } from '@/store/stepUpStore'
import { authApi } from '@/lib/api/auth'
import { apiError } from '@/lib/api/axios'
import { Modal, Button, Field, Input, ErrorBanner } from '@/components/ui/kit'

/** Mounted once at the app root; opens when an API call answers STEP_UP_REQUIRED. */
export default function StepUpModal() {
  const pending = useStepUpStore((s) => s.pending)
  // Unmounted between prompts, so each one starts with an empty form.
  return pending ? <StepUpPrompt /> : null
}

function StepUpPrompt() {
  const usesCode = useAuthStore((s) => !!s.user?.two_factor_enabled)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await authApi.confirm(usesCode ? { code: value } : { password: value })
      confirmStepUp()
    } catch (err) {
      setError(err.response?.status === 422
        ? (usesCode ? 'That code didn’t work. Enter the current code from your app.' : 'Incorrect password.')
        : apiError(err))
      setValue('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal size="sm" title="Confirm it’s you" onClose={cancelStepUp}
      subtitle={usesCode ? 'Enter the 6-digit code from your authenticator app to continue.' : 'Enter your password to continue.'}>
      <form onSubmit={submit} className="space-y-4">
        <ErrorBanner message={error || undefined} />
        {usesCode ? (
          <Field label="Authentication code">
            <Input autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required
              placeholder="123456" className="tracking-[0.3em]" value={value}
              onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} />
          </Field>
        ) : (
          <Field label="Password">
            <Input autoFocus type="password" autoComplete="current-password" required value={value}
              onChange={(e) => setValue(e.target.value)} />
          </Field>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={cancelStepUp}>Cancel</Button>
          <Button type="submit" loading={busy} disabled={usesCode ? value.length !== 6 : !value}>Confirm</Button>
        </div>
      </form>
    </Modal>
  )
}
