import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Clock } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'
import { cn } from '@/lib/utils'

/** The running trial for whoever manages billing, or null. Ticks every minute. */
function useTrial() {
  const subscription = useAuthStore((s) => s.subscription)
  const { can, isPlatformAdmin } = useRole()
  const [now, setNow] = useState(() => Date.now())

  const active = subscription?.status === 'trialing' && subscription.trial_ends_at && !isPlatformAdmin && can('billing.manage')
  useEffect(() => {
    if (!active) return undefined
    const t = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(t)
  }, [active])

  if (!active) return null
  const end = new Date(subscription.trial_ends_at).getTime()
  const start = subscription.trial_started_at ? new Date(subscription.trial_started_at).getTime() : end - 14 * 86400000
  const left = Math.max(0, end - now)
  return {
    end,
    left,
    days: Math.floor(left / 86400000),
    daysLeft: Math.ceil(left / 86400000),
    hours: Math.floor((left % 86400000) / 3600000),
    minutes: Math.floor((left % 3600000) / 60000),
    progress: Math.min(100, Math.max(0, (left / Math.max(1, end - start)) * 100)),
    confirmed: subscription.plan_confirmed,
    plan: subscription.plan_name,
    urgent: left < 3 * 86400000,
  }
}

/** Top bar chip: "Trial: 6d 23h left". Wide screens only; the sidebar card says the same. */
export function TrialChip() {
  const trial = useTrial()
  if (!trial) return null
  return (
    <Link to="/settings/billing" title="Trial time left. Open Plan & billing"
      className={cn('hidden h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-medium ring-1 2xl:flex',
        trial.urgent ? 'bg-amber-50 text-amber-800 ring-amber-600/25' : 'bg-emerald-50 text-emerald-800 ring-emerald-600/20')}>
      <Clock size={12} aria-hidden="true" />
      <span className="num">Trial: {trial.days}d {trial.hours}h left</span>
    </Link>
  )
}

/** Sidebar card: when the trial ends, time left and a progress bar. */
export function TrialCard() {
  const trial = useTrial()
  if (!trial) return null
  const endLabel = new Date(trial.end).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
  return (
    <Link to="/settings/billing"
      className="mx-3 mt-2 block rounded-xl border border-white/10 bg-white/[0.07] px-3 py-2.5 transition-colors hover:bg-white/[0.11]">
      <p className={cn('flex items-center gap-1.5 text-xs font-semibold', trial.urgent ? 'text-amber-300' : 'text-emerald-300')}>
        <Clock size={13} className="shrink-0" aria-hidden="true" />
        <span className="truncate">{trial.plan} trial: {trial.daysLeft} day{trial.daysLeft === 1 ? '' : 's'} left</span>
      </p>
      <p className="mt-0.5 text-xs text-blue-100/80">
        {trial.confirmed ? `${trial.plan} billing starts ${endLabel}` : `Moves to Free on ${endLabel}`}
      </p>
      <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
        <div className={cn('h-full rounded-full', trial.urgent ? 'bg-amber-400' : 'bg-emerald-400')} style={{ width: `${trial.progress}%` }} />
      </div>
    </Link>
  )
}
