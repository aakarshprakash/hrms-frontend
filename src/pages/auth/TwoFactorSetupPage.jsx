import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { ShieldCheck, Copy, Check } from 'lucide-react'
import { authApi, payloadOf } from '@/lib/api/auth'
import { useAuthStore } from '@/store/authStore'
import { homePathFor } from '@/lib/session'
import { Card, Button, Field, Input, ErrorBanner } from '@/components/ui/kit'
import RecoveryCodes from '@/components/security/RecoveryCodes'

/**
 * Two-factor enrolment: scan QR → confirm a code → save recovery codes.
 * Forced when the organisation requires 2FA (ProtectedRoute redirects here);
 * then the only way out is signing out.
 */
export default function TwoFactorSetupPage() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const setUser = useAuthStore((s) => s.setUser)
  const logout = useAuthStore((s) => s.logout)
  const forced = !!user?.two_factor_required && !user?.two_factor_enabled
  const [setup, setSetup] = useState(null)        // { secret, otpauth_url }
  const [codes, setCodes] = useState(null)        // recovery codes after confirm
  const [code, setCode] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)

  async function run(fn) {
    setError(null)
    setBusy(true)
    try { await fn() } catch (err) { setError(err) } finally { setBusy(false) }
  }

  const begin = () => run(async () => setSetup(payloadOf(await authApi.twoFactorSetup())))

  const confirm = (e) => {
    e.preventDefault()
    return run(async () => {
      try {
        setCodes(payloadOf(await authApi.twoFactorConfirm({ code })).recovery_codes ?? [])
      } catch (err) {
        setCode('')
        throw err
      }
    })
  }

  function finish() {
    const updated = { ...user, two_factor_enabled: true }
    setUser(updated)
    navigate(forced ? homePathFor(updated) : '/account/security', { replace: true })
  }

  async function copySecret() {
    try {
      await navigator.clipboard.writeText(setup.secret)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* clipboard blocked: secret is on screen */ }
  }

  let body
  if (codes) {
    body = <RecoveryCodes codes={codes} onDone={finish} />
  } else if (user?.two_factor_enabled) {
    body = <p className="text-sm text-slate-600">Two-factor authentication is already on for your account.</p>
  } else if (!setup) {
    body = (
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          You’ll need an authenticator app on your phone, such as <b>Google Authenticator</b> or <b>Microsoft Authenticator</b>.
        </p>
        <Button className="w-full" loading={busy} onClick={begin}>Begin setup</Button>
      </div>
    )
  } else {
    body = (
      <form onSubmit={confirm} className="space-y-4">
        <p className="text-sm text-slate-600">
          1. Open Google Authenticator or Microsoft Authenticator and scan this QR code.
        </p>
        <div className="flex justify-center rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
          <QRCodeSVG value={setup.otpauth_url} size={176} level="M" />
        </div>
        <div>
          <p className="text-xs text-slate-500">Can’t scan? Enter this key instead:</p>
          <div className="mt-1 flex items-center gap-2">
            <code className="flex-1 select-all break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-sm text-slate-800">
              {setup.secret.match(/.{1,4}/g)?.join(' ')}
            </code>
            <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copySecret}>{copied ? 'Copied' : 'Copy'}</Button>
          </div>
        </div>
        <Field label="2. Enter the 6-digit code from the app">
          <Input autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required
            placeholder="123456" className="tracking-[0.3em]" value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Button type="submit" className="w-full" loading={busy} disabled={code.length !== 6}>Turn on two-factor</Button>
      </form>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600/10 text-blue-600"><ShieldCheck size={22} /></div>
          <h1 className="text-xl font-bold text-slate-900">Two-factor authentication</h1>
          <p className="mt-1 text-sm text-slate-500">
            {forced ? 'Your organisation requires two-factor authentication. Set it up to continue.' : 'Add a second step to signing in.'}
          </p>
        </div>
        <Card>
          <ErrorBanner error={error} message={error?.response?.status === 422 ? 'That code didn’t work. Enter the current code from your app.' : undefined} className="mb-4" />
          {body}
        </Card>
        {forced ? (
          <button onClick={async () => { try { await authApi.logout() } catch { /* already invalid */ } logout(); navigate('/login') }} className="mt-4 w-full text-center text-xs text-slate-500 hover:text-slate-600">
            Sign out instead
          </button>
        ) : !codes && (
          <Link to="/account/security" className="mt-4 block text-center text-xs text-slate-500 hover:text-slate-600">Back to security</Link>
        )}
      </div>
    </div>
  )
}
