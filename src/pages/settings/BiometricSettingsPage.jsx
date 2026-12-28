import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import {
  Fingerprint, Settings2, RefreshCw, CheckCircle2, AlertCircle, AlertTriangle, History, Clock, IdCard, Users, Activity,
  PlugZap, Search, HelpCircle, Wifi,
} from 'lucide-react'
import { biometricApi } from '@/lib/api/biometric'
import { attendanceApi } from '@/lib/api/attendance'
import { employeeApi } from '@/lib/api/employees'
import { apiError } from '@/lib/api/axios'
import { Spinner } from '@/components/ui/Spinner'
import EmployeePicker from '@/components/ui/EmployeePicker'
import { cn } from '@/lib/utils'
import {
  PageHeader, Card, Button, Modal, Field, Input, Toggle, StatusPill, EmptyState, ErrorBanner, Tabs, Pagination, Select,
} from '@/components/ui/kit'

const DEFAULT_API_URL = 'https://bio.kochi.digital/api/fetch-punches'
const MAX_SYNC_DAYS = 31
/** No punch for this long from an enabled device during a working week usually means it's offline. */
const SILENT_HOURS = 24

/** YYYY-MM-DD in the browser's own timezone (toISOString would give the UTC date). */
function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n); return localDate(d) }
const daysBetween = (a, b) => Math.round((new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000)

function ago(iso) {
  if (!iso) return null
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 24) return `${hrs} h ago`
  const d = Math.round(hrs / 24)
  return `${d} day${d === 1 ? '' : 's'} ago`
}
const when = (iso) => iso && new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

const STATUS = {
  enabled: { tone: 'green', label: 'Syncing' },
  disabled: { tone: 'amber', label: 'Paused' },
  unconfigured: { tone: 'slate', label: 'Not set up' },
}

export default function BiometricSettingsPage() {
  const qc = useQueryClient()
  const [configFor, setConfigFor] = useState(null)
  const [syncFor, setSyncFor] = useState(null)
  const [mapFor, setMapFor] = useState(null) // { branch, tab }

  const { data: payload, isLoading, error } = useQuery({
    queryKey: ['biometric-branches'],
    // Staleness is judged at fetch time (refetched every minute), keeping render pure.
    queryFn: () => biometricApi.listBranches().then((r) => {
      const last = r.data?.meta?.scheduler_last_run_at
      return { ...r.data, schedulerStale: !last || Date.now() - new Date(last).getTime() > 10 * 60_000 }
    }),
    refetchInterval: 60_000,
  })
  const branches = payload?.data ?? []
  const lastRun = payload?.meta?.scheduler_last_run_at
  const schedulerStale = payload?.schedulerStale
  const refresh = () => qc.invalidateQueries({ queryKey: ['biometric-branches'] })
  const live = branches.filter((b) => b.biometric_config?.enabled).length
  const issues = branches.reduce((n, b) => n + (b.biometric_config?.enabled ? Number(b.device_stats?.unmatched_codes ?? 0) : 0), 0)

  return (
    <div>
      <PageHeader icon={Fingerprint} title="Biometric devices"
        subtitle={branches.length
          ? `${live} of ${branches.length} branch${branches.length === 1 ? '' : 'es'} pull punches from devices automatically every 5 minutes.${issues ? ` ${issues} device code${issues === 1 ? '' : 's'} need mapping.` : ''}`
          : 'Pull punches from each branch’s attendance devices instead of manual entry.'} />

      <ErrorBanner error={error} message={error ? 'Couldn’t load branches: you may not have access to biometric settings.' : undefined} className="mb-4" />
      {payload && live > 0 && schedulerStale && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-semibold">{payload.meta?.web_fallback ? 'The server’s scheduled tasks aren’t running' : 'Automatic sync is not running'}</p>
          <p className="mt-0.5">
            {lastRun ? `The server scheduler last ran ${ago(lastRun)}.` : 'The server scheduler has never run.'}{' '}
            {payload.meta?.web_fallback
              ? 'Punches are still pulled from devices every 5 minutes while people use PeopleNex, but nightly jobs such as backups wait for the server. Ask whoever manages your hosting to add a cron job that runs '
              : 'Punches arrive only when someone presses Sync. Ask your server admin to add a cron job that runs '}
            <code className="rounded bg-amber-100 px-1">php artisan schedule:run</code> every minute.
          </p>
        </div>
      )}
      {isLoading ? <div className="flex justify-center py-20"><Spinner className="h-8 w-8" /></div> : !error && (
        branches.length === 0 ? <Card><EmptyState icon={Fingerprint} title="No branches available" /></Card> : (
          <div className="space-y-4">
            {branches.map((branch) => (
              <BranchDevice key={branch.id} branch={branch}
                onConfigure={() => setConfigFor(branch)}
                onSync={() => setSyncFor(branch)}
                onMap={(tab) => setMapFor({ branch, tab })} />
            ))}
            <HowItWorks />
          </div>
        )
      )}

      {configFor && <ConfigModal branch={configFor} onClose={() => setConfigFor(null)} onSaved={() => { refresh(); setConfigFor(null) }} />}
      {syncFor && (
        <SyncModal branch={syncFor} onClose={() => { setSyncFor(null); refresh() }}
          onMap={() => { const b = syncFor; setSyncFor(null); refresh(); setMapFor({ branch: b, tab: 'unknown' }) }} />
      )}
      {mapFor && <MapCodesModal branch={mapFor.branch} initialTab={mapFor.tab} onClose={() => { setMapFor(null); refresh() }} />}
    </div>
  )
}

function BranchDevice({ branch, onConfigure, onSync, onMap }) {
  const cfg = branch.biometric_config
  const s = branch.device_stats ?? {}
  const status = !cfg ? 'unconfigured' : cfg.enabled ? 'enabled' : 'disabled'
  const unmapped = Math.max(0, (s.employees ?? 0) - (s.mapped ?? 0))
  const coverage = s.employees ? Math.round(((s.mapped ?? 0) / s.employees) * 100) : 0
  const [now] = useState(Date.now)
  const lastPunchHours = s.last_punch_at ? (now - new Date(s.last_punch_at).getTime()) / 3600000 : null
  const silent = status === 'enabled' && (lastPunchHours === null || lastPunchHours > SILENT_HOURS)

  return (
    <Card padded={false}>
      <div className="flex flex-wrap items-center gap-3 px-5 py-4">
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset',
          status === 'enabled' ? 'bg-emerald-50 text-emerald-600 ring-emerald-200' : 'bg-slate-50 text-slate-500 ring-slate-200')}>
          <Fingerprint size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-slate-900">{branch.name}</p>
            <StatusPill tone={STATUS[status].tone} label={STATUS[status].label} />
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
            {cfg ? <span>Institution code <span className="font-mono font-semibold text-slate-700">{cfg.ins_code}</span></span> : <span>No device integration yet</span>}
            {cfg?.last_synced_at && <span className="flex items-center gap-1"><Clock size={11} />Last synced {ago(cfg.last_synced_at)}</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon={Settings2} onClick={onConfigure}>{cfg ? 'Configure' : 'Set up'}</Button>
          <Button variant="secondary" size="sm" icon={IdCard} onClick={() => onMap(s.unmatched_codes ? 'unknown' : 'staff')}>Map codes</Button>
          <Button size="sm" icon={RefreshCw} disabled={status !== 'enabled'} onClick={onSync}>Sync now</Button>
        </div>
      </div>

      {/* Device health: mapping coverage, unknown codes, last punch, today */}
      <div className="grid grid-cols-2 gap-px border-t border-slate-100 bg-slate-100 lg:grid-cols-4">
        <button onClick={() => onMap('staff')} className="bg-white px-5 py-3 text-left transition-colors hover:bg-slate-50">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Users size={12} /> Staff with a device code</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{s.mapped ?? 0}<span className="text-sm font-normal text-slate-500"> / {s.employees ?? 0}</span></p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div className={cn('h-full rounded-full', coverage === 100 ? 'bg-emerald-500' : coverage >= 80 ? 'bg-blue-500' : 'bg-amber-500')} style={{ width: `${coverage}%` }} />
          </div>
        </button>
        <button onClick={() => onMap('unknown')} className="bg-white px-5 py-3 text-left transition-colors hover:bg-slate-50">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><HelpCircle size={12} /> Unknown device codes</p>
          <p className={cn('mt-0.5 text-lg font-semibold tabular-nums', s.unmatched_codes ? 'text-amber-600' : 'text-slate-900')}>{s.unmatched_codes ?? 0}</p>
          <p className="text-2xs text-slate-500">{s.unmatched_codes ? 'Punches waiting for an employee' : 'Every punch is matched'}</p>
        </button>
        <div className="bg-white px-5 py-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Activity size={12} /> Last punch received</p>
          <p className={cn('mt-0.5 text-lg font-semibold', silent ? 'text-rose-600' : 'text-slate-900')}>{s.last_punch_at ? ago(s.last_punch_at) : '—'}</p>
          <p className="text-2xs text-slate-500">{s.last_punch_at ? when(s.last_punch_at) : 'No device punches yet'}</p>
        </div>
        <div className="bg-white px-5 py-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Fingerprint size={12} /> Punches today</p>
          <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-900">{s.punches_today ?? 0}</p>
          <p className="text-2xs text-slate-500">From the device, in the branch’s timezone</p>
        </div>
      </div>

      {(cfg?.last_sync_status === 'failed' || silent || (status === 'enabled' && unmapped > 0)) && (
        <div className="space-y-2 border-t border-slate-100 px-5 py-3">
          {cfg?.last_sync_status === 'failed' && (
            <p className="flex items-start gap-2 text-xs text-rose-700"><AlertCircle size={14} className="mt-0.5 shrink-0" />Last sync failed: {cfg.last_sync_message}</p>
          )}
          {silent && cfg?.last_sync_status !== 'failed' && (
            <p className="flex items-start gap-2 text-xs text-rose-700">
              <Wifi size={14} className="mt-0.5 shrink-0" />
              {s.last_punch_at ? `No punch has arrived for ${ago(s.last_punch_at).replace(' ago', '')}.` : 'No punch has arrived from this device yet.'} Check the device is powered and online, or test the connection.
            </p>
          )}
          {status === 'enabled' && unmapped > 0 && (
            <p className="flex items-start gap-2 text-xs text-amber-800">
              <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
              <span>{unmapped} active employee{unmapped === 1 ? ' has' : 's have'} no device code, so their punches can’t be matched. <button className="font-semibold underline" onClick={() => onMap('staff')}>Map codes</button></span>
            </p>
          )}
        </div>
      )}
    </Card>
  )
}

function HowItWorks() {
  return (
    <div className="grid gap-3 rounded-xl border border-dashed border-slate-300 px-5 py-4 text-xs text-slate-500 sm:grid-cols-3">
      <p><b className="text-slate-700">1. Connect.</b> Enter the URL, institution code and token from the device vendor, then test the connection.</p>
      <p><b className="text-slate-700">2. Map codes.</b> Give each employee the ID they use on the device. Unknown codes from past punches can be mapped later; their punches are linked then.</p>
      <p><b className="text-slate-700">3. Automatic.</b> Punches are pulled every hour (today and yesterday). Use Sync now to backfill up to {MAX_SYNC_DAYS} days at a time.</p>
    </div>
  )
}

function ConfigModal({ branch, onClose, onSaved }) {
  const cfg = branch.biometric_config
  const [form, setForm] = useState({
    api_url: cfg?.api_url ?? DEFAULT_API_URL,
    ins_code: cfg?.ins_code ?? '',
    api_token: '',
    enabled: cfg?.enabled ?? true,
  })
  const set = (k) => (v) => { setForm((f) => ({ ...f, [k]: v })); test.reset() }

  const save = useMutation({
    mutationFn: () => biometricApi.saveConfig(branch.id, form),
    onSuccess: onSaved,
  })
  const test = useMutation({
    mutationFn: () => biometricApi.test(branch.id, { api_url: form.api_url, ins_code: form.ins_code, api_token: form.api_token || undefined }),
  })
  const fieldError = (k) => save.error?.response?.data?.errors?.[k]?.[0]
  const canTest = form.api_url && form.ins_code && (form.api_token || cfg)

  return (
    <Modal title={`${cfg ? 'Configure' : 'Set up'} device sync`} subtitle={branch.name} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={save.isPending} disabled={!form.api_url || !form.ins_code || (!cfg && !form.api_token)} onClick={() => save.mutate()}>Save</Button>
      </>}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
        <ErrorBanner error={save.error && !save.error.response?.data?.errors ? save.error : null} />
        <Field label="API endpoint URL" required hint="From your biometric vendor’s activation letter." error={fieldError('api_url')}>
          <Input type="url" value={form.api_url} onChange={(e) => set('api_url')(e.target.value)} />
        </Field>
        <Field label="Institution code" required error={fieldError('ins_code')}>
          <Input className="font-mono" value={form.ins_code} placeholder="e.g. GITK" onChange={(e) => set('ins_code')(e.target.value)} />
        </Field>
        <Field label="Bearer token" required={!cfg} error={fieldError('api_token')} hint={cfg ? 'Leave blank to keep the saved token.' : undefined}>
          <Input type="password" autoComplete="off" value={form.api_token} placeholder={cfg ? '••••••••' : 'Paste the token from the activation letter'}
            onChange={(e) => set('api_token')(e.target.value)} />
        </Field>

        <div className="rounded-lg border border-slate-200 p-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-600">Check these settings reach the provider before saving. Nothing is imported.</p>
            <Button type="button" size="sm" variant="secondary" icon={PlugZap} loading={test.isPending} disabled={!canTest} onClick={() => test.mutate()}>Test connection</Button>
          </div>
          {test.isSuccess && (
            <p className="mt-2 flex items-start gap-2 text-xs text-emerald-700"><CheckCircle2 size={14} className="mt-0.5 shrink-0" />{test.data?.data?.message}</p>
          )}
          {test.isError && (
            <p className="mt-2 flex items-start gap-2 text-xs text-rose-700"><AlertCircle size={14} className="mt-0.5 shrink-0" />{apiError(test.error, 'Could not reach the provider.')}</p>
          )}
        </div>

        <Toggle checked={form.enabled} onChange={set('enabled')} label="Sync automatically"
          description="Pulls today’s and yesterday’s punches every hour, and allows Sync now." />
      </form>
    </Modal>
  )
}

function SyncModal({ branch, onClose, onMap }) {
  const today = localDate()
  const [dateFrom, setDateFrom] = useState(today)
  const [dateTo, setDateTo] = useState(today)

  const { data: logs = [] } = useQuery({
    queryKey: ['biometric-logs', branch.id],
    queryFn: () => biometricApi.logs(branch.id).then((r) => r.data?.data ?? []),
  })
  const qc = useQueryClient()
  const sync = useMutation({
    mutationFn: () => biometricApi.sync(branch.id, { date_from: dateFrom, date_to: dateTo }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['biometric-logs', branch.id] }),
  })
  const span = daysBetween(dateFrom, dateTo)
  const rangeError = span < 0 ? 'The start date is after the end date.' : span > MAX_SYNC_DAYS ? `Sync at most ${MAX_SYNC_DAYS} days at a time.` : null
  const log = sync.data?.data?.data

  const presets = [
    ['Today', today, today],
    ['Yesterday', addDays(today, -1), addDays(today, -1)],
    ['Last 7 days', addDays(today, -6), today],
    ['This month', `${today.slice(0, 8)}01`, today],
  ]

  return (
    <Modal title="Sync attendance" subtitle={`${branch.name}: fetch punches from the device provider and process those days.`} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose}>Close</Button>
        <Button icon={RefreshCw} loading={sync.isPending} disabled={!!rangeError} onClick={() => sync.mutate()}>{sync.isPending ? 'Fetching punches…' : 'Run sync'}</Button>
      </>}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          {presets.map(([label, from, to]) => (
            <button key={label} type="button" onClick={() => { setDateFrom(from); setDateTo(to); sync.reset() }}
              className={cn('rounded-md px-2.5 py-1 text-xs font-medium ring-1 ring-inset transition-colors',
                dateFrom === from && dateTo === to ? 'bg-blue-50 text-blue-700 ring-blue-200' : 'text-slate-600 ring-slate-200 hover:bg-slate-50')}>{label}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From"><Input type="date" max={today} value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); sync.reset() }} /></Field>
          <Field label="To"><Input type="date" max={today} value={dateTo} onChange={(e) => { setDateTo(e.target.value); sync.reset() }} /></Field>
        </div>
        {rangeError ? <p className="text-xs text-rose-600">{rangeError}</p> : (
          <p className="text-xs text-slate-500">{span + 1} day{span === 0 ? '' : 's'}. Re-syncing a day is safe: punches already imported are skipped.</p>
        )}

        <ErrorBanner error={sync.error} />
        {log && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 size={15} /> Sync complete</p>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Metric value={log.total_fetched} label="Punches fetched" />
              <Metric value={log.matched_count} label="Employee-days processed" tone="text-emerald-600" />
              <Metric value={log.unmatched_count} label="Unknown codes" tone={log.unmatched_count ? 'text-amber-600' : undefined} />
            </div>
            {log.unmatched_count > 0 && (
              <p className="mt-3 text-xs text-amber-800">
                Punches from {log.unmatched_count} code{log.unmatched_count === 1 ? '' : 's'} are kept until you say whose they are. <button className="font-semibold underline" onClick={onMap}>Map them now</button>
              </p>
            )}
          </div>
        )}

        <div>
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500"><History size={13} /> Recent syncs</p>
          {logs.length === 0 ? <p className="py-3 text-center text-xs text-slate-500">No sync history yet.</p> : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {logs.slice(0, 8).map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                  <span className="text-slate-700">{l.date_from === l.date_to ? l.date_from : `${l.date_from} → ${l.date_to}`}</span>
                  <span className="text-slate-500">{l.triggered_by?.name ?? 'Auto'} · {ago(l.created_at)}</span>
                  <span className="text-slate-500">{l.total_fetched ?? 0} punches · {l.unmatched_count} unknown</span>
                  <StatusPill status={l.status === 'success' ? 'success' : 'failed'} label={l.status} dot={false} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

function Metric({ value, label, tone }) {
  return (
    <div className="rounded-lg bg-white px-2 py-2">
      <p className={cn('text-lg font-bold tabular-nums text-slate-800', tone)}>{value ?? 0}</p>
      <p className="text-2xs text-slate-500">{label}</p>
    </div>
  )
}

/**
 * Two ways to link people and device IDs: say whose an unknown code is (its past punches are linked
 * and those days processed), or type each employee's code. Works while the vendor API is down.
 */
function MapCodesModal({ branch, initialTab = 'staff', onClose }) {
  const [tab, setTab] = useState(initialTab)
  const { data: unknown = [], isLoading: loadingUnknown } = useQuery({
    queryKey: ['unmatched-codes', branch.id],
    queryFn: () => attendanceApi.unmatchedCodes({ branch_id: branch.id }).then((r) => r.data?.data ?? []),
  })

  return (
    <Modal size="lg" title="Map device codes" subtitle={`${branch.name}: link each person to the ID they use on the device.`} onClose={onClose}
      footer={<Button variant="secondary" onClick={onClose}>Done</Button>}>
      <div className="space-y-4">
        <Tabs value={tab} onChange={setTab} tabs={[
          { key: 'unknown', label: 'Unknown codes', count: unknown.length },
          { key: 'staff', label: 'Staff codes' },
        ]} />
        {tab === 'unknown'
          ? <UnknownCodes branch={branch} codes={unknown} loading={loadingUnknown} />
          : <StaffCodes branch={branch} />}
      </div>
    </Modal>
  )
}

function UnknownCodes({ branch, codes, loading }) {
  const qc = useQueryClient()
  const [done, setDone] = useState({}) // code -> message
  const map = useMutation({
    mutationFn: ({ employee, code }) => attendanceApi.mapDeviceCode(employee.id, { device_emp_code: code }),
    onSuccess: (res, { employee, code }) => {
      setDone((d) => ({ ...d, [code]: `${employee.name}: ${res.data?.message ?? 'mapped.'}` }))
      qc.invalidateQueries({ queryKey: ['employees'] })
      qc.invalidateQueries({ queryKey: ['attendance'] })
    },
  })

  if (loading) return <div className="flex justify-center py-10"><Spinner className="h-6 w-6" /></div>
  if (codes.length === 0) {
    return <EmptyState icon={CheckCircle2} title="No unknown codes" description="Every punch received from the device belongs to an employee." />
  }
  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">These IDs punched on the device but nobody has them. Pick whose each one is: their punches are linked and those days processed.</p>
      <ErrorBanner error={map.error} />
      {codes.map((c) => (
        <div key={c.device_emp_code} className="flex flex-col gap-2 rounded-lg border border-slate-200 px-3 py-2.5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-semibold text-slate-700">{c.device_emp_code}</span>
            <span className="text-xs text-slate-500">{c.punches} punch{c.punches === 1 ? '' : 'es'} · {c.first_seen?.slice(0, 10)}{c.last_seen && c.last_seen.slice(0, 10) !== c.first_seen?.slice(0, 10) ? ` → ${c.last_seen.slice(0, 10)}` : ''}</span>
          </div>
          {done[c.device_emp_code] ? (
            <span className="flex items-center gap-1 text-xs font-medium text-emerald-700"><CheckCircle2 size={13} />{done[c.device_emp_code]}</span>
          ) : (
            <div className="sm:w-64">
              <EmployeePicker value={null} placeholder="Whose code is this?" params={{ branch_id: branch.id, status: 'active', biometric: 'unmapped' }}
                onChange={(e) => e && map.mutate({ employee: e, code: c.device_emp_code })} />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function StaffCodes({ branch }) {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [filter, setFilter] = useState('unmapped')
  const [page, setPage] = useState(1)
  const [drafts, setDrafts] = useState({})
  const [saved, setSaved] = useState({})
  const [rowError, setRowError] = useState({})

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(search.trim()); setPage(1) }, 250)
    return () => clearTimeout(t)
  }, [search])

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['employees', 'biometric-map', branch.id, debounced, filter, page],
    queryFn: () => employeeApi.list({
      branch_id: branch.id, status: 'active', search: debounced || undefined, per_page: 50, page,
      biometric: filter === 'all' ? undefined : filter,
    }).then((r) => r.data),
    placeholderData: keepPreviousData,
  })
  const employees = data?.data ?? []

  // A code is saved through map-device-code so punches already received under it are linked too.
  const save = useMutation({
    mutationFn: ({ emp, code }) => (code ? attendanceApi.mapDeviceCode(emp.id, { device_emp_code: code }) : employeeApi.update(emp.id, { biometric_emp_code: null })),
    onMutate: ({ emp }) => setRowError((e) => ({ ...e, [emp.id]: null })),
    onSuccess: (res, { emp }) => {
      setSaved((s) => ({ ...s, [emp.id]: res.data?.data?.days_linked ? `Saved · ${res.data.data.days_linked} day(s) linked` : 'Saved' }))
      setTimeout(() => setSaved((s) => ({ ...s, [emp.id]: null })), 2500)
      qc.invalidateQueries({ queryKey: ['unmatched-codes', branch.id] })
    },
    onError: (err, { emp }) => setRowError((e) => ({ ...e, [emp.id]: err.response?.data?.errors?.device_emp_code?.[0] ?? apiError(err, 'Could not save that code.') })),
    onSettled: () => qc.invalidateQueries({ queryKey: ['employees', 'biometric-map', branch.id] }),
  })

  const name = (e) => e.full_name ?? `${e.first_name ?? ''} ${e.last_name ?? ''}`.trim()

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <Input className="pl-8" placeholder="Search name, employee code or device code…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="sm:w-44" value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1) }}>
          <option value="unmapped">No device code</option>
          <option value="mapped">Has a device code</option>
          <option value="all">Everyone</option>
        </Select>
      </div>

      {isLoading ? <div className="flex justify-center py-10"><Spinner className="h-6 w-6" /></div> : employees.length === 0 ? (
        <EmptyState icon={filter === 'unmapped' && !debounced ? CheckCircle2 : Users}
          title={filter === 'unmapped' && !debounced ? 'Everyone has a device code' : 'No matching employees'} />
      ) : (
        <div className={cn('divide-y divide-slate-100 rounded-lg border border-slate-200', isFetching && 'opacity-70')}>
          {employees.map((emp) => {
            const current = emp.biometric_emp_code ?? ''
            const val = drafts[emp.id] ?? current
            const dirty = val.trim() !== current
            const pending = save.isPending && save.variables?.emp.id === emp.id
            return (
              <div key={emp.id} className="px-3 py-2">
                <form className="flex items-center gap-2.5" onSubmit={(e) => { e.preventDefault(); if (dirty) save.mutate({ emp, code: val.trim() }) }}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{name(emp)}</p>
                    <p className="text-xs text-slate-500">{emp.employee_code}{emp.department?.name ? ` · ${emp.department.name}` : ''}</p>
                  </div>
                  <Input className="w-28 font-mono" placeholder="Device ID" value={val} maxLength={50}
                    onChange={(e) => setDrafts((d) => ({ ...d, [emp.id]: e.target.value }))} />
                  <Button type="submit" size="sm" variant={saved[emp.id] ? 'soft' : 'primary'} loading={pending} disabled={!dirty && !saved[emp.id]} className="w-20 justify-center">
                    {saved[emp.id] ? 'Saved' : 'Save'}
                  </Button>
                </form>
                {saved[emp.id] && saved[emp.id] !== 'Saved' && <p className="mt-1 text-right text-xs text-emerald-700">{saved[emp.id]}</p>}
                {rowError[emp.id] && <p className="mt-1 text-right text-xs text-rose-600">{rowError[emp.id]}</p>}
              </div>
            )
          })}
        </div>
      )}
      <Pagination meta={data?.meta} onPage={setPage} />
    </div>
  )
}
