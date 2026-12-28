import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { UserPlus } from 'lucide-react'
import { billingApi } from '@/lib/api/billing'
import { Spinner } from '@/components/ui/Spinner'
import { Card, CardHeader, Toggle, ErrorBanner, QueryError } from '@/components/ui/kit'

/**
 * Self-serve sign-up: when off, the login page and the website hide
 * "Start a free trial" and the sign-up endpoints refuse new organisations.
 * Existing organisations and their trials are not affected.
 */
export default function PlatformSignupSettings() {
  const qc = useQueryClient()
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['platform-billing-settings'],
    queryFn: () => billingApi.platformBillingSettings().then((r) => r.data.data),
  })
  const save = useMutation({
    mutationFn: (open) => billingApi.updatePlatformBillingSettings({ public_signup: open }),
    onSuccess: (res) => qc.setQueryData(['platform-billing-settings'], res.data.data),
  })

  if (error && !data) return <Card><QueryError title="Couldn’t load sign-up settings" onRetry={refetch} retrying={isFetching} error={error} /></Card>
  if (isLoading || !data) return <div className="flex justify-center py-24"><Spinner className="h-8 w-8" /></div>

  return (
    <Card>
      <CardHeader icon={UserPlus} title="Sign-up and free trial" subtitle="Whether new organisations can create an account themselves." />
      <div className="p-5">
        <Toggle checked={data.public_signup} disabled={save.isPending} onChange={(v) => save.mutate(v)}
          label="Show “Start a free trial”"
          description={data.public_signup
            ? `On: the login page and the website offer a free trial. New organisations get ${data.trial_days} days on the Growth plan, then move to Free if they don’t pay.`
            : 'Off: the trial button is hidden on the login page and the website, and nobody can sign up. You can still add organisations from Companies.'} />
        <ErrorBanner error={save.error} className="mt-3" />
      </div>
    </Card>
  )
}
