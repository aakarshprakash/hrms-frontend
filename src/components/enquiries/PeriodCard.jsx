import { Card, Field, Input } from '@/components/ui/kit'

/** From and to dates for the report and performance tabs. */
export default function PeriodCard({ period, onChange, label, children }) {
  return (
    <Card className="flex flex-wrap items-end gap-4">
      <Field label={label} htmlFor="period-from"><Input id="period-from" type="date" value={period.from} max={period.to} onChange={(e) => onChange({ ...period, from: e.target.value })} /></Field>
      <Field label="To" htmlFor="period-to"><Input id="period-to" type="date" value={period.to} min={period.from} onChange={(e) => onChange({ ...period, to: e.target.value })} /></Field>
      <p className="min-w-60 flex-1 pb-2 text-xs text-slate-500">{children}</p>
    </Card>
  )
}
