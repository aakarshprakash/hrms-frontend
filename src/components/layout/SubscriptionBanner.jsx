import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, AlertTriangle, Lock, X } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useRole } from '@/hooks/useRole'

/**
 * For whoever manages billing: trial ending soon, trial ended, or an
 * overdue invoice -- one line, with the way to fix it.
 */
export default function SubscriptionBanner() {
  const subscription = useAuthStore((s) => s.subscription)
  const { can, isPlatformAdmin } = useRole()
  const dismissKey = `hrms-banner-dismissed:${subscription?.status}`
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(dismissKey) === '1')

  if (!subscription || isPlatformAdmin || !can('billing.manage') || dismissed) return null

  const { status, trial_days_left: daysLeft, plan_confirmed: confirmed, plan_name: plan } = subscription
  let tone = null
  let icon = CalendarClock
  let text = null

  if (status === 'trialing' && !confirmed && daysLeft !== null && daysLeft <= 7) {
    tone = 'bg-primary text-on-primary'
    text = `${daysLeft === 0 ? `Your ${plan} trial ends today` : `${daysLeft} day${daysLeft === 1 ? '' : 's'} left in your ${plan} trial`}. After that you move to the Free plan.`
  } else if (status === 'expired' || status === 'cancelled') {
    tone = 'bg-slate-800 text-white'
    icon = Lock
    text = 'You’re on the Free plan. Attendance, leave and employee records keep working; payroll, the mobile app and other paid modules are paused. Your data is kept.'
  } else if (status === 'past_due') {
    tone = 'bg-amber-500 text-amber-950'
    icon = AlertTriangle
    text = 'A subscription invoice is overdue.'
  }

  if (!text) return null
  const Icon = icon

  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-sm font-medium ${tone}`}>
      <Icon size={15} className="shrink-0" />
      <span>{text}</span>
      <Link to="/settings/billing" className="rounded-lg bg-white/20 px-2.5 py-0.5 font-semibold hover:bg-white/30">
        {status === 'past_due' ? 'Pay now' : 'See plans'}
      </Link>
      {status !== 'past_due' && (
        <button type="button" aria-label="Hide this message" onClick={() => { sessionStorage.setItem(dismissKey, '1'); setDismissed(true) }}
          className="rounded p-1 opacity-80 hover:bg-white/20 hover:opacity-100">
          <X size={14} />
        </button>
      )}
    </div>
  )
}
