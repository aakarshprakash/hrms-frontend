import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { KeyRound, Copy, Check, Mail, ShieldCheck, Wand2, PencilLine, UserPlus } from 'lucide-react'
import { userApi } from '@/lib/api/users'
import { employeeApi } from '@/lib/api/employees'
import { Modal, Button, Field, Input, Toggle, ErrorBanner } from '@/components/ui/kit'
import { cn } from '@/lib/utils'

/**
 * Quick password reset for admins and branch admins.
 *
 * target: { kind: 'user' | 'employee', id, name, email, hasLogin }
 *  - a user's login is reset;
 *  - an employee's login is reset, or created first when they have none.
 * Either way the person must choose a new password at their next sign-in and is signed out everywhere.
 * A generated password is shown once, here, so it can be passed on if the email doesn't arrive.
 */
export default function ResetPasswordModal({ target, onClose }) {
  const qc = useQueryClient()
  const creating = target.kind === 'employee' && !target.hasLogin
  const [mode, setMode] = useState('auto')
  const [password, setPassword] = useState('')
  const [sendEmail, setSendEmail] = useState(!!target.email)
  const [copied, setCopied] = useState(false)

  const mutation = useMutation({
    mutationFn: (payload) => (target.kind === 'user' ? userApi.resetPassword(target.id, payload) : employeeApi.resetPassword(target.id, payload)),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users'] })
      qc.invalidateQueries({ queryKey: ['employee', String(target.id)] })
      qc.invalidateQueries({ queryKey: ['employees'] })
    },
  })

  const result = mutation.data?.data
  const credentials = result?.credentials

  function submit(e) {
    e.preventDefault()
    mutation.mutate({ mode, password: mode === 'manual' ? password : undefined, send_email: sendEmail })
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(credentials.password)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* clipboard unavailable: the password is on screen to copy by hand */ }
  }

  // ── Done: show what happened ────────────────────────────────────────────
  if (credentials) {
    return (
      <Modal size="sm" title={credentials.created ? 'Login created' : 'Password reset'} onClose={onClose}
        footer={<Button onClick={onClose}>Done</Button>}>
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-emerald-50 px-4 py-3 text-emerald-900">
            <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-600" />
            <p className="text-[14px]">
              {credentials.created ? <>A login was created for <b>{target.name}</b>.</> : <><b>{target.name}</b> has been signed out everywhere.</>}
              {' '}They must choose a new password the next time they sign in.
            </p>
          </div>

          {credentials.password && (
            <div>
              <p className="mb-1.5 text-[13px] font-semibold text-slate-600">Temporary password</p>
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 pl-4">
                <code className="flex-1 select-all break-all font-mono text-[18px] font-bold tracking-wider text-slate-900">{credentials.password}</code>
                <Button size="sm" variant="secondary" icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
              </div>
              <p className="mt-1.5 text-[12px] text-slate-500">Shown only now. If you close this you would need to reset again.</p>
            </div>
          )}

          <p className={cn('flex items-start gap-2 text-[13px]', credentials.email_sent ? 'text-slate-600' : 'text-amber-700')}>
            <Mail size={14} className="mt-0.5 shrink-0" />
            {credentials.email_sent
              ? <>Emailed to {credentials.email}.</>
              : sendEmail
                ? <>The email could not be sent. Give {credentials.password ? 'them the password above' : 'them the password you chose'} yourself.</>
                : <>No email was sent. Give {credentials.password ? 'them the password above' : 'them the password you chose'} yourself.</>}
          </p>
        </div>
      </Modal>
    )
  }

  // ── Form ────────────────────────────────────────────────────────────────
  const MODES = [
    ['auto', Wand2, 'Generate one', 'A random temporary password, shown to you once.'],
    ['manual', PencilLine, 'I’ll type one', 'Choose the temporary password yourself.'],
  ]

  return (
    <Modal size="sm" title={creating ? `Create login for ${target.name}` : `Reset password for ${target.name}`}
      subtitle={creating ? 'They have no login yet, so they can’t sign in.' : 'They will be signed out everywhere and must choose a new password at next sign-in.'}
      onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button type="submit" form="reset-form" icon={creating ? UserPlus : KeyRound} loading={mutation.isPending}
          disabled={mode === 'manual' && password.length < 8}>
          {creating ? 'Create login' : 'Reset password'}
        </Button>
      </>}>
      <form id="reset-form" onSubmit={submit} className="space-y-4">
        <ErrorBanner error={mutation.error} />

        <div className="grid grid-cols-2 gap-2">
          {MODES.map(([key, Icon, label, desc]) => (
            <button key={key} type="button" onClick={() => setMode(key)}
              className={cn('rounded-xl border-2 p-3 text-left transition-all', mode === key ? 'border-blue-500 bg-blue-50/50' : 'border-slate-200 hover:border-slate-300')}>
              <p className="flex items-center gap-1.5 text-[14px] font-bold text-slate-800"><Icon size={14} className="text-blue-600" /> {label}</p>
              <p className="mt-0.5 text-[12px] leading-snug text-slate-500">{desc}</p>
            </button>
          ))}
        </div>

        {mode === 'manual' && (
          <Field label="Temporary password" required hint="At least 8 characters, with letters and numbers.">
            <Input autoFocus required minLength={8} autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        )}

        <div className="rounded-xl border border-slate-200 p-3">
          <Toggle checked={sendEmail} onChange={setSendEmail} disabled={!target.email}
            label={target.email ? `Email it to ${target.email}` : 'No email address on file'}
            description="Sent from your organisation’s mail server if you’ve set one up." />
        </div>
      </form>
    </Modal>
  )
}
