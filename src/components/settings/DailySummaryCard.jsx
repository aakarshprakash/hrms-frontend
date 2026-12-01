import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarCheck2, Save, Send } from 'lucide-react'
import { notificationApi } from '@/lib/api/notifications'
import { apiError } from '@/lib/api/axios'
import { Button, Card, ErrorBanner, Field, Input, Toggle } from '@/components/ui/kit'

const CHANNEL_LABEL = { in_app: 'the app (and phone notification)', email: 'email', sms: 'SMS', whatsapp: 'WhatsApp' }

/**
 * The owner's morning message: who came, who's late or absent, who's on leave, and which teams
 * are short, per branch -- to owners and branch admins at the time chosen here. Where it goes
 * (WhatsApp, email…) is set with every other event under "What gets sent".
 */
export default function DailySummaryCard() {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['daily-summary'], queryFn: () => notificationApi.dailySummary().then((r) => r.data.data) })
  const [draft, setDraft] = useState(null)
  const form = draft ?? (data ? { enabled: data.enabled, time: data.time } : null)

  const save = useMutation({
    mutationFn: () => notificationApi.saveDailySummary(form),
    onSuccess: () => { setDraft(null); qc.invalidateQueries({ queryKey: ['daily-summary'] }) },
  })
  const send = useMutation({ mutationFn: () => notificationApi.sendDailySummary().then((r) => r.data) })

  if (!form) return null
  const channels = (data.channels ?? []).map((c) => CHANNEL_LABEL[c] ?? c)

  return (
    <Card className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><CalendarCheck2 size={20} /></span>
        <div className="flex-1">
          <p className="font-semibold text-slate-900">Daily attendance summary</p>
          <p className="text-sm text-slate-500">
            Every working day, owners and branch admins get one message: who came, who is late or absent, who is on leave,
            and which teams are below their minimum staffing.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <Toggle checked={form.enabled} onChange={(v) => setDraft({ ...form, enabled: v })} label="Send it" />
        <Field label={`Time (${data.timezone ?? 'organisation time'})`}>
          <Input type="time" className="w-36" value={form.time} disabled={!form.enabled} onChange={(e) => setDraft({ ...form, time: e.target.value })} />
        </Field>
        <Button icon={Save} loading={save.isPending} disabled={!draft} onClick={() => save.mutate()}>Save</Button>
        <Button variant="secondary" icon={Send} loading={send.isPending} onClick={() => send.mutate()}>Send today’s now</Button>
      </div>
      <p className="text-xs text-slate-500">
        Goes by {channels.length ? channels.join(', ') : 'the app'}. To get it on WhatsApp, switch WhatsApp on above and tick it for
        “Daily attendance summary” under <span className="font-medium">What gets sent</span>.
        {data.last_sent_at && <> Last sent {new Date(data.last_sent_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.</>}
      </p>
      {send.data?.message && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{send.data.message}</p>}
      <ErrorBanner error={save.error ?? send.error} message={(save.error ?? send.error) ? apiError(save.error ?? send.error) : undefined} />
    </Card>
  )
}
