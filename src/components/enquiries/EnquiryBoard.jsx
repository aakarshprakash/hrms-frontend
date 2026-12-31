import { useMutation, useQuery, keepPreviousData } from '@tanstack/react-query'
import { enquiryApi } from '@/lib/api/enquiries'
import { apiError } from '@/lib/api/axios'
import { dateLabel, money } from '@/lib/format'
import { DEAL_STAGES, ENQUIRY_STATUS } from '@/lib/enquiries'
import { cn } from '@/lib/utils'
import { Spinner } from '@/components/ui/Spinner'
import { ErrorBanner, QueryError } from '@/components/ui/kit'
import Board from './Board'

function BoardView({ queryKey, queryFn, move, onMoved, ...board }) {
  const { data, error, refetch, isFetching } = useQuery({ queryKey, queryFn: () => queryFn().then((r) => r.data), placeholderData: keepPreviousData })
  const save = useMutation({ mutationFn: move, onSuccess: (r) => onMoved(r.data.message) })

  if (error && !data) return <QueryError title="Couldn’t load the board" onRetry={refetch} retrying={isFetching} error={error} />
  if (!data) return <div className="flex justify-center py-16"><Spinner className="h-6 w-6" /></div>
  return (
    <>
      <ErrorBanner className="mx-4 mt-4" error={save.error} message={save.error ? apiError(save.error) : undefined} />
      {data.meta.truncated && <p className="mx-4 mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Showing the first 500. Use the filters to see the rest.</p>}
      <Board cards={data.data} busy={save.isPending} onMove={(card, to, reason) => save.mutate({ card, to, reason })} {...board} />
      <p className="px-4 pb-4 text-xs text-slate-500">Won and lost stay here for 30 days.</p>
    </>
  )
}

/** Enquiries by status. */
export function LeadBoard({ params, onOpen, onMoved }) {
  return (
    <BoardView queryKey={['enquiries', 'board', params]} queryFn={() => enquiryApi.list({ ...params, view: 'board' })} onMoved={onMoved}
      columns={ENQUIRY_STATUS} field="status" move={({ card, to, reason }) => enquiryApi.update(card.id, { status: to, lost_reason: reason })}
      renderCard={(e) => (
        <button type="button" className="block w-full text-left" onClick={() => onOpen(e.id)}>
          <span className="block font-medium text-slate-900">{e.customer_name}</span>
          <span className="line-clamp-2 text-slate-600">{e.requirement}</span>
          <span className="mt-1 block text-xs text-slate-500">
            {e.assignee?.name ?? 'Nobody'}{e.next_follow_up_on && <span className={cn(e.overdue && 'font-medium text-red-600')}> · {dateLabel(e.next_follow_up_on)}</span>}
          </span>
        </button>
      )} />
  )
}

/** Deals by stage, with the value in each. */
export function DealBoard({ params, onOpen, onMoved }) {
  return (
    <BoardView queryKey={['enquiry-deals', params]} queryFn={() => enquiryApi.deals(params)} onMoved={onMoved}
      columns={DEAL_STAGES} field="stage" move={({ card, to, reason }) => enquiryApi.updateDeal(card.id, { stage: to, lost_reason: reason })}
      renderSummary={(deals) => money(deals.reduce((sum, d) => sum + d.value, 0))}
      renderCard={(d) => (
        <button type="button" className="block w-full text-left" onClick={() => onOpen(d.enquiry_id)}>
          <span className="block font-medium text-slate-900">{d.title}</span>
          <span className="block text-slate-600">{d.customer_name} · {money(d.value)}</span>
          <span className="mt-1 block text-xs text-slate-500">{d.assignee ?? 'Nobody'}{d.expected_close_on && ` · closes ${dateLabel(d.expected_close_on)}`}</span>
        </button>
      )} />
  )
}
