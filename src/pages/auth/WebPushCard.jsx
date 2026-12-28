import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MonitorSmartphone } from 'lucide-react'
import { Card, Button, ErrorBanner } from '@/components/ui/kit'
import { webPushSupported, webPushState, enableWebPush, disableWebPush } from '@/lib/webPush'

/** Turn push notifications on or off for this browser (asks permission only on the click). */
export default function WebPushCard({ serverReady }) {
  const qc = useQueryClient()
  const [state, setState] = useState(webPushState)
  const toggle = useMutation({
    mutationFn: () => (state === 'on' ? disableWebPush() : enableWebPush()),
    onSettled: () => {
      setState(webPushState())
      qc.invalidateQueries({ queryKey: ['my-notification-preferences'] })
    },
  })

  if (!webPushSupported || !serverReady) return null

  const error = toggle.error
  return (
    <Card className="space-y-3">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><MonitorSmartphone size={17} /></div>
          <div>
            <p className="font-medium text-slate-800">Push on this browser</p>
            <p className="text-xs text-slate-500">
              {state === 'on' ? 'On — approvals, decisions and announcements pop up even when this tab is closed.'
                : state === 'blocked' ? 'Blocked in this browser’s site settings. Allow notifications for this site, then reload.'
                : 'Get a notification on this computer or phone browser when something needs you.'}
            </p>
          </div>
        </div>
        {state !== 'blocked' && (
          <Button variant={state === 'on' ? 'secondary' : 'primary'} loading={toggle.isPending} onClick={() => toggle.mutate()}>
            {state === 'on' ? 'Turn off' : 'Enable'}
          </Button>
        )}
      </div>
      <ErrorBanner error={error} message={error && !error.response ? error.message : undefined} />
    </Card>
  )
}
