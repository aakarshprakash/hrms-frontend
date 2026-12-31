import { useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Trophy } from 'lucide-react'
import { enquiryApi } from '@/lib/api/enquiries'
import { money, todayISO } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Card, CardHeader, QueryError, Table } from '@/components/ui/kit'
import PeriodCard from './PeriodCard'

const percent = (v) => (v == null ? '–' : `${v}%`)
const duration = (m) => {
  if (m == null) return '–'
  if (m < 60) return `${m} min`
  return m < 2880 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.round(m / 1440)} days`
}

const COLUMNS = [
  { key: 'name', label: 'Employee', render: (r) => <div><p className="font-medium text-slate-900">{r.name}</p><p className="text-xs text-slate-500">{r.branch}</p></div> },
  { key: 'won', label: 'Won', align: 'right' },
  { key: 'lost', label: 'Lost', align: 'right' },
  { key: 'win_rate', label: 'Win rate', align: 'right', render: (r) => percent(r.win_rate) },
  { key: 'sales', label: 'Deals won', align: 'right', render: (r) => money(r.sales) },
  { key: 'followed_up', label: 'Followed up', align: 'right' },
  { key: 'same_day_rate', label: 'Same-day reply', align: 'right', render: (r) => percent(r.same_day_rate) },
  { key: 'response_minutes', label: 'Average reply', align: 'right', render: (r) => duration(r.response_minutes) },
  { key: 'open', label: 'Open now', align: 'right' },
  { key: 'overdue', label: 'Overdue now', align: 'right', render: (r) => <span className={cn(r.overdue > 0 && 'font-medium text-red-600')}>{r.overdue}</span> },
]

/** Results per person, best first. Staff without enquiries.manage get only their own row. */
export default function EnquiryPerformance({ branchId, canManage }) {
  const [period, setPeriod] = useState(() => ({ from: `${todayISO().slice(0, 8)}01`, to: todayISO() }))
  const params = { ...period, branch_id: branchId || undefined }
  const { data, error, refetch, isFetching, isLoading } = useQuery({
    queryKey: ['enquiry-performance', params], queryFn: () => enquiryApi.performance(params).then((r) => r.data.data),
    enabled: !!period.from && !!period.to && period.from <= period.to, placeholderData: keepPreviousData,
  })

  return (
    <div className="space-y-6">
      <PeriodCard period={period} onChange={setPeriod} label="Work done from">
        Won, lost and deals are what closed in these dates, for whoever holds the enquiry. Replies count from when an enquiry was added; one handed over before any reply counts for nobody.
      </PeriodCard>
      <Card padded={false}>
        <CardHeader icon={Trophy} title={canManage ? 'Employee performance' : 'My performance'} subtitle={canManage ? 'Most won first.' : undefined} />
        {error && !data ? <QueryError title="Couldn’t load performance" onRetry={refetch} retrying={isFetching} error={error} />
          : <Table loading={isLoading} columns={COLUMNS} rows={data ?? []} rowKey="id" empty="No enquiry work in these dates." />}
      </Card>
    </div>
  )
}
