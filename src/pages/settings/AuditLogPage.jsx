import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { History, Lock } from 'lucide-react'
import api from '@/lib/api/axios'
import { Spinner } from '@/components/ui/Spinner'
import { PageHeader, Card, Select, Input, StatusPill, EmptyState, Pagination, ErrorBanner } from '@/components/ui/kit'
import { dateLabel, dateTimeLabel } from '@/lib/format'

const LOGS = [
  { key: '', label: 'All areas' },
  { key: 'employee', label: 'Employees' },
  { key: 'payroll', label: 'Payroll' },
  { key: 'leave', label: 'Leave' },
  { key: 'attendance', label: 'Attendance (manual edits)' },
  { key: 'organisation', label: 'Organisation' },
  { key: 'settings', label: 'Settings' },
  { key: 'security', label: 'Security (sign-ins, exports, access)' },
]

const EVENTS = [
  { key: '', label: 'All events' },
  { key: 'login', label: 'Sign-ins' },
  { key: 'login_failed', label: 'Failed sign-ins' },
  { key: 'new_device_login', label: 'New-device sign-ins' },
  { key: 'logout', label: 'Sign-outs' },
  { key: 'logout_all', label: 'Signed out everywhere' },
  { key: 'session_revoked', label: 'Device signed out' },
  { key: 'sessions_revoked_others', label: 'Other devices signed out' },
  { key: 'session_idle_expired', label: 'Idle timeouts' },
  { key: 'password_changed', label: 'Password changes' },
  { key: 'data_export', label: 'Exports & downloads' },
  { key: 'pii_viewed', label: 'Sensitive details viewed' },
  { key: 'role_changed', label: 'Role changes' },
  { key: 'permissions_changed', label: 'Permission changes' },
]

// Context shown for security entries (never values of sensitive fields).
const DETAIL_KEYS = ['email', 'reason', 'export', 'rows', 'ip', 'device', 'session_device', 'count']

const EVENT_TONES = { created: 'green', updated: 'blue', deleted: 'red', role_changed: 'purple', permissions_changed: 'purple', status_changed: 'amber', login_failed: 'red', new_device_login: 'amber', data_export: 'blue', pii_viewed: 'amber' }

function humanize(key) {
  return String(key).replace(/_id$/, '').replace(/_/g, ' ')
}

function formatValue(v) {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'Yes' : 'No'
  if (Array.isArray(v)) return v.join(', ') || '—'
  if (typeof v === 'object') return JSON.stringify(v)
  const s = String(v)
  return /^\d{4}-\d{2}-\d{2}T/.test(s) ? dateLabel(s) : s
}

export default function AuditLogPage() {
  const [log, setLog] = useState('')
  const [event, setEvent] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)

  const { data, isLoading, error } = useQuery({
    queryKey: ['audit-logs', log, event, from, to, page],
    queryFn: () => api.get('/audit-logs', { params: { log: log || undefined, event: event || undefined, from: from || undefined, to: to || undefined, page } }).then((r) => r.data),
    placeholderData: (p) => p,
  })

  return (
    <div>
      <PageHeader icon={History} title="Audit trail"
        subtitle="Every change to employee, payroll and access data — who, what and when. Sensitive values are never shown." />

      <div className="mb-4 flex flex-wrap gap-2">
        <Select className="w-auto" value={log} onChange={(e) => { setLog(e.target.value); setPage(1) }}>
          {LOGS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
        </Select>
        <Select className="w-auto" value={event} onChange={(e) => { setEvent(e.target.value); setPage(1) }}>
          {EVENTS.map((ev) => <option key={ev.key} value={ev.key}>{ev.label}</option>)}
        </Select>
        <Input type="date" className="w-auto" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1) }} />
        <Input type="date" className="w-auto" value={to} onChange={(e) => { setTo(e.target.value); setPage(1) }} />
      </div>

      <Card padded={false}>
        {isLoading ? <div className="flex justify-center py-16"><Spinner className="h-8 w-8" /></div> : error ? <ErrorBanner error={error} className="m-4" /> : (
          (data?.data ?? []).length === 0
            ? <EmptyState icon={History} title="No changes recorded" description="Changes will appear here as people edit records." />
            : (
              <ul className="divide-y divide-slate-100">
                {data.data.map((entry) => {
                  const newVals = entry.changes?.new ?? {}
                  const oldVals = entry.changes?.old ?? {}
                  const keys = Object.keys(newVals)
                  return (
                    <li key={entry.id} className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill tone={EVENT_TONES[entry.event] ?? 'slate'} label={humanize(entry.event ?? entry.description)} />
                        {entry.subject_id
                          ? <span className="text-sm font-medium capitalize text-slate-800">{humanize(entry.subject)} #{entry.subject_id}</span>
                          : <span className="text-sm font-medium text-slate-800">{entry.description}</span>}
                        <span className="text-xs text-slate-500">by {entry.causer?.name ?? 'System'}</span>
                        <span className="ml-auto text-xs text-slate-500">{dateTimeLabel(entry.created_at)}</span>
                      </div>
                      {entry.details && (
                        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                          {entry.subject_id && <span className="text-slate-700">{entry.description}</span>}
                          {DETAIL_KEYS.filter((k) => entry.details[k] !== undefined && entry.details[k] !== null).map((k) => (
                            <span key={k}><span className="font-medium capitalize">{humanize(k)}:</span> {formatValue(entry.details[k])}</span>
                          ))}
                          {entry.details.filters && Object.keys(entry.details.filters).length > 0 && (
                            <span><span className="font-medium">Filters:</span> {formatValue(entry.details.filters)}</span>
                          )}
                        </div>
                      )}
                      {(keys.length > 0 || entry.sensitive_changed?.length > 0) && (
                        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                          {keys.slice(0, 12).map((k) => (
                            <span key={k} className="text-slate-600">
                              <span className="font-medium capitalize text-slate-500">{humanize(k)}:</span>{' '}
                              {entry.event === 'updated' && <><span className="text-slate-500 line-through">{formatValue(oldVals[k])}</span> → </>}
                              <span className="text-slate-800">{formatValue(newVals[k])}</span>
                            </span>
                          ))}
                          {(entry.sensitive_changed ?? []).map((k) => (
                            <span key={k} className="inline-flex items-center gap-1 text-amber-700">
                              <Lock size={11} /> <span className="capitalize">{humanize(k)}</span> changed
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            )
        )}
      </Card>
      <Pagination meta={data?.meta} onPage={setPage} />
    </div>
  )
}
