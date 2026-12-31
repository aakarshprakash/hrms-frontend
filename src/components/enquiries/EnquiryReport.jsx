import { useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { enquiryApi } from '@/lib/api/enquiries'
import { money, todayISO } from '@/lib/format'
import { Card, CardHeader, QueryError, StatCard, Table } from '@/components/ui/kit'
import PeriodCard from './PeriodCard'

const COLUMNS = [
  { key: 'total', label: 'Enquiries', align: 'right' },
  { key: 'open', label: 'Open', align: 'right' },
  { key: 'won', label: 'Won', align: 'right' },
  { key: 'lost', label: 'Lost', align: 'right' },
  { key: 'conversion', label: 'Conversion', align: 'right', render: (r) => `${r.conversion}%` },
  { key: 'sales', label: 'Deals won', align: 'right', render: (r) => money(r.sales) },
]

/** Enquiries added in a period and how they turned out, by staff, source and campaign. */
export default function EnquiryReport({ branchId }) {
  const [period, setPeriod] = useState(() => ({ from: `${todayISO().slice(0, 8)}01`, to: todayISO() }))
  const valid = period.from && period.to && period.from <= period.to
  const params = { ...period, branch_id: branchId || undefined }
  const { data, error, refetch, isFetching, isLoading } = useQuery({
    queryKey: ['enquiry-report', params], queryFn: () => enquiryApi.report(params).then((r) => r.data.data), enabled: !!valid, placeholderData: keepPreviousData,
  })

  return (
    <div className="space-y-6">
      <PeriodCard period={period} onChange={setPeriod} label="Added from">Enquiries added in these dates and where they stand now. Conversion is won out of all added.</PeriodCard>
      {error && !data ? <Card><QueryError title="Couldn’t load the report" onRetry={refetch} retrying={isFetching} error={error} /></Card> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Enquiries" value={data?.totals.total} />
            <StatCard label="Won" value={data?.totals.won} hint={data && `${data.totals.lost} lost, ${data.totals.open} still open`} />
            <StatCard label="Conversion" value={data && `${data.totals.conversion}%`} />
            <StatCard label="Deals won" value={data && money(data.totals.sales)} />
          </div>
          {[['by_staff', 'By staff', 'Handled by'], ['by_source', 'By source', 'Source'], ['by_campaign', 'By campaign', 'Campaign']].map(([key, title, label]) => (
            <Card key={key} padded={false}>
              <CardHeader title={title} />
              <Table loading={isLoading} rowKey="name" rows={data?.[key] ?? []} columns={[{ key: 'name', label, cellClassName: 'font-medium text-slate-900' }, ...COLUMNS]} />
            </Card>
          ))}
        </>
      )}
    </div>
  )
}
