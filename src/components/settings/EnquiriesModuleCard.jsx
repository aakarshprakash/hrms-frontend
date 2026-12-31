import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PhoneIncoming } from 'lucide-react'
import { enquiryApi } from '@/lib/api/enquiries'
import { apiError } from '@/lib/api/axios'
import { refreshSession } from '@/lib/session'
import { Card, CardHeader, ErrorBanner, Toggle } from '@/components/ui/kit'

/** Switches the Enquiries module (and its menu entry) on or off for the whole organisation. */
export default function EnquiriesModuleCard() {
  const qc = useQueryClient()
  const { data, error } = useQuery({ queryKey: ['enquiry-settings'], queryFn: () => enquiryApi.settings().then((r) => r.data.data) })
  const save = useMutation({
    mutationFn: (settings) => enquiryApi.saveSettings(settings).then((r) => r.data.data),
    onSuccess: async (saved) => {
      qc.setQueryData(['enquiry-settings'], saved)
      await refreshSession()   // the menu follows the session's modules
    },
  })
  const problem = save.error ?? error

  return (
    <Card padded={false} className="mt-6">
      <CardHeader icon={PhoneIncoming} title="Enquiries" subtitle="Track customer enquiries and pass them on when staff are absent." />
      <div className="space-y-3 p-5">
        {data && (
          <Toggle checked={data.enabled} disabled={save.isPending || (!data.in_plan && !data.enabled)} onChange={(enabled) => save.mutate({ enabled })} label="Use the Enquiries module"
            description={data.in_plan ? 'Adds Enquiries to everyone’s menu. Switching it off hides it; the enquiries are kept.' : 'Not included in your current plan.'} />
        )}
        {data?.enabled && (
          <fieldset disabled={save.isPending} className="border-t border-slate-100 pt-3">
            <legend className="sr-only">Automatic assignment</legend>
            <p className="text-sm font-medium text-slate-800">Automatic assignment takes turns between</p>
            <p className="mb-2 text-xs text-slate-500">Used for “Automatic” on a new enquiry and for imported rows with nobody named. People who are in today come first. Tick nobody to switch it off.</p>
            <div className="grid max-h-60 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {data.staff.map((p) => (
                <label key={p.id} className="flex items-center gap-2 text-sm text-slate-700">
                  <input type="checkbox" className="rounded border-slate-300" checked={data.round_robin_ids.includes(p.id)}
                    onChange={(e) => save.mutate({ round_robin_ids: e.target.checked ? [...data.round_robin_ids, p.id] : data.round_robin_ids.filter((id) => id !== p.id) })} />
                  {p.name}<span className="text-xs text-slate-500">{p.branch}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <ErrorBanner error={problem} message={problem ? apiError(problem) : undefined} />
      </div>
    </Card>
  )
}
