import { Link } from 'react-router-dom'
import { money, dateLabel } from '@/lib/format'

const TYPE_LABELS = { leave: 'Leave', overtime: 'Overtime', regularization: 'Punch correction' }

/**
 * The people a payroll 422 names: `pending` (PENDING_REQUESTS at finalize) or
 * `employees` (NEGATIVE_NET_PAY at finalize or bank export). `data` is the JSON error body.
 */
export default function PayrollBlockers({ data }) {
  const pending = Array.isArray(data?.pending) ? data.pending : []
  const negative = Array.isArray(data?.employees) ? data.employees : []
  if (!pending.length && !negative.length) return null

  return (
    <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-slate-200">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2 font-medium">Employee</th>
            <th className="px-3 py-2 font-medium">{pending.length ? 'Request' : 'Net pay'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {pending.map((p) => (
            <tr key={`${p.type}-${p.id}`}>
              <td className="px-3 py-2"><Who name={p.employee_name} code={p.employee_code} /></td>
              <td className="px-3 py-2">
                {/* The approvals page tabs are keyed by the same type names the API sends. */}
                <Link to={`/approvals?tab=${p.type}`} className="text-blue-600 hover:underline">{TYPE_LABELS[p.type] ?? p.type}</Link>
                {p.date && <span className="ml-1 text-xs text-slate-500">{dateLabel(p.date)}</span>}
              </td>
            </tr>
          ))}
          {negative.map((e, i) => (
            <tr key={e.employee_id ?? e.employee_code ?? i}>
              <td className="px-3 py-2"><Who name={e.employee_name ?? e.name} code={e.employee_code} /></td>
              <td className="px-3 py-2 font-medium text-rose-600">{money(e.net_pay)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Who({ name, code }) {
  return <><p className="font-medium text-slate-800">{name || '—'}</p>{code && <p className="text-xs text-slate-500">{code}</p>}</>
}
