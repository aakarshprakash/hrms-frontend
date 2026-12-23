import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Monitor, Smartphone } from 'lucide-react'
import { authApi } from '@/lib/api/auth'
import { Card, Button, ErrorBanner, StatusPill } from '@/components/ui/kit'
import { Spinner } from '@/components/ui/Spinner'

const when = (iso) => (iso ? new Date(iso).toLocaleString() : 'Never')

/** The signed-in user's sessions: where they are signed in, and a way to end any of them. */
export default function SessionsCard() {
  const qc = useQueryClient()
  const { data: sessions = [], isLoading, error } = useQuery({
    queryKey: ['auth-sessions'],
    queryFn: () => authApi.sessions().then((r) => r.data.data ?? []),
  })
  const refresh = () => qc.invalidateQueries({ queryKey: ['auth-sessions'] })
  const revoke = useMutation({ mutationFn: (id) => authApi.revokeSession(id), onSuccess: refresh })
  const revokeOthers = useMutation({ mutationFn: () => authApi.revokeOtherSessions(), onSuccess: refresh })
  const others = sessions.filter((s) => !s.is_current).length

  return (
    <Card className="mt-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-semibold text-slate-900">Signed-in devices</p>
          <p className="text-sm text-slate-500">Sign out any device you don&apos;t recognise, or a shared computer you forgot to sign out of.</p>
        </div>
        <Button variant="secondary" loading={revokeOthers.isPending} disabled={others === 0} onClick={() => revokeOthers.mutate()}>
          Sign out all other devices
        </Button>
      </div>
      <ErrorBanner error={error ?? revoke.error ?? revokeOthers.error} className="mt-3" />
      {isLoading ? <div className="flex justify-center py-6"><Spinner className="h-6 w-6" /></div> : (
        <ul className="mt-4 divide-y divide-slate-100">
          {sessions.map((s) => {
            const Icon = s.is_mobile ? Smartphone : Monitor
            return (
              <li key={s.id} className="flex items-center gap-3 py-3">
                <Icon size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium text-slate-800">{s.device}</span>
                    {s.is_current && <StatusPill tone="green" label="This device" />}
                  </div>
                  <p className="text-xs text-slate-500">
                    {s.ip ?? 'Unknown IP'} · Last active {when(s.last_used_at)} · Signed in {when(s.created_at)}
                  </p>
                </div>
                {!s.is_current && (
                  <Button variant="secondary" size="sm" loading={revoke.isPending && revoke.variables === s.id} onClick={() => revoke.mutate(s.id)}>
                    Sign out
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}
