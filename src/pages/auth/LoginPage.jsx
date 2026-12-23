import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useNavigate, useSearchParams, Link } from 'react-router-dom'
import { Eye, EyeOff, CheckCircle2, Mail, Lock, ArrowRight, ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { authApi, payloadOf } from '@/lib/api/auth'
import { billingApi } from '@/lib/api/billing'
import { apiError } from '@/lib/api/axios'
import { homePathFor } from '@/lib/session'
import AuthLayout from '@/components/layout/AuthLayout'
import { Button, Field, Input, ErrorBanner } from '@/components/ui/kit'

const INPUT_CLASS = '!h-12 rounded-xl text-sm'

const schema = z.object({
  email: z.string().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})

export default function LoginPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const setAuth = useAuthStore((s) => s.setAuth)
  const [showPassword, setShowPassword] = useState(false)
  const qc = useQueryClient()
  const { data: publicConfig } = useQuery({
    queryKey: ['public-config'],
    queryFn: () => billingApi.publicConfig().then((r) => r.data.data),
    staleTime: 10 * 60 * 1000,
    retry: false,
  })
  // Why the previous session ended (deactivated account, suspended organisation...).
  const [serverError, setServerError] = useState(() => {
    const reason = sessionStorage.getItem('hrms-logout-reason')
    sessionStorage.removeItem('hrms-logout-reason')
    return reason ?? ''
  })

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(schema) })
  // Set when the password was right but the account has 2FA on.
  const [challengeToken, setChallengeToken] = useState(null)

  function signIn(payload) {
    const { user, token, branches, company, features, subscription, businesses } = payload
    qc.clear()
    setAuth(user, token, branches ?? [], { company, features, subscription, businesses })
    navigate(homePathFor(user), { replace: true })
  }

  async function onSubmit(data) {
    setServerError('')
    try {
      const payload = payloadOf(await authApi.login(data))
      if (payload.two_factor) setChallengeToken(payload.challenge_token)
      else signIn(payload)
    } catch (err) {
      setServerError(err.response?.status === 429
        ? 'Too many sign-in attempts. Please wait a minute and try again.'
        : apiError(err, 'Login failed. Please try again.'))
    }
  }

  if (challengeToken) {
    return (
      <TwoFactorStep challengeToken={challengeToken} onSignedIn={signIn}
        onExpired={(message) => { setChallengeToken(null); setServerError(message) }} />
    )
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to your PeopleNex workspace."
      footer={publicConfig?.signup && <>New to PeopleNex? <Link to="/signup" className="font-semibold text-blue-600 hover:underline">Start a free trial</Link></>}>
      {params.get('reset') && !serverError && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
          <CheckCircle2 size={16} /> Password updated — sign in with your new password.
        </div>
      )}
      <ErrorBanner message={serverError || undefined} className="mb-4" />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <Field label="Work email" htmlFor="email" error={errors.email?.message}>
          <div className="relative">
            <Mail size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input id="email" type="email" autoComplete="email" placeholder="you@company.com" className={cn(INPUT_CLASS, 'pl-11', errors.email && 'border-rose-400')} {...register('email')} />
          </div>
        </Field>
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="text-sm font-medium text-slate-700">Password</label>
            <Link to="/forgot-password" className="text-sm font-medium text-blue-600 hover:underline">Forgot password?</Link>
          </div>
          <div className="relative">
            <Lock size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••"
              className={cn(INPUT_CLASS, 'pl-11 pr-11', errors.password && 'border-rose-400')} {...register('password')} />
            <button type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 flex items-center px-3.5 text-slate-500 hover:text-slate-600">
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>}
        </div>
        <Button type="submit" size="lg" loading={isSubmitting} className="!h-12 w-full rounded-xl text-base font-semibold">
          {isSubmitting ? 'Signing in…' : <>Sign in <ArrowRight size={18} /></>}
        </Button>
      </form>
    </AuthLayout>
  )
}

/** Second sign-in step: authenticator code, or a one-time recovery code. */
function TwoFactorStep({ challengeToken, onSignedIn, onExpired }) {
  const [useRecovery, setUseRecovery] = useState(false)
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const body = useRecovery ? { challenge_token: challengeToken, recovery_code: value.trim() } : { challenge_token: challengeToken, code: value }
      onSignedIn(payloadOf(await authApi.twoFactorChallenge(body)))
    } catch (err) {
      const status = err.response?.status
      if (status === 410) {
        onExpired('Your sign-in took too long. Enter your email and password again.')
        return
      }
      setValue('')
      setError(status === 422
        ? (useRecovery ? 'That recovery code isn’t valid.' : 'That code didn’t work. Enter the current code from your app.')
        : status === 429 ? 'Too many attempts. Please wait a minute and try again.' : apiError(err))
    } finally {
      setBusy(false)
    }
  }

  function toggle() {
    setUseRecovery((v) => !v)
    setValue('')
    setError('')
  }

  return (
    <AuthLayout title="Two-factor authentication"
      subtitle={useRecovery ? 'Enter one of your saved recovery codes.' : 'Enter the 6-digit code from your authenticator app.'}>
      <ErrorBanner message={error || undefined} className="mb-4" />
      <form onSubmit={submit} className="space-y-4">
        {useRecovery ? (
          <Field label="Recovery code">
            <Input key="recovery" autoFocus autoComplete="off" autoCapitalize="off" spellCheck={false} required
              className={cn(INPUT_CLASS, 'font-mono')} value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
        ) : (
          <Field label="Authentication code">
            <div className="relative">
              <ShieldCheck size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input key="code" autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required
                placeholder="123456" className={cn(INPUT_CLASS, 'pl-11 tracking-[0.3em]')} value={value}
                onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} />
            </div>
          </Field>
        )}
        <Button type="submit" size="lg" loading={busy} disabled={useRecovery ? !value.trim() : value.length !== 6}
          className="!h-12 w-full rounded-xl text-base font-semibold">
          {busy ? 'Verifying…' : 'Verify'}
        </Button>
      </form>
      <button type="button" onClick={toggle} className="mt-4 w-full text-center text-sm font-medium text-blue-600 hover:underline">
        {useRecovery ? 'Use an authenticator code' : 'Use a recovery code'}
      </button>
    </AuthLayout>
  )
}
