import { useState } from 'react'
import { cn } from '@/lib/utils'
import { Button, Field, Input, Modal, Select, StatusPill } from '@/components/ui/kit'

/**
 * Columns of cards. Drag a card to another column, or use its "Move to"
 * menu (keyboard and touch). Moving to `lost` asks for the reason first.
 * columns: { key: [tone, label] }; cards need `id` and the column in `field`.
 */
export default function Board({ columns, cards, field, onMove, busy, renderCard, renderSummary }) {
  const [dragging, setDragging] = useState(null)
  const [over, setOver] = useState(null)
  const [losing, setLosing] = useState(null)
  const [reason, setReason] = useState('')

  const move = (card, column) => {
    if (!card || card[field] === column) return
    if (column === 'lost') { setReason(''); setLosing(card) } else onMove(card, column)
  }

  return (
    <div className="flex gap-3 overflow-x-auto p-4" aria-busy={busy || undefined}>
      {Object.entries(columns).map(([key, [tone, label]]) => {
        const mine = cards.filter((c) => c[field] === key)
        return (
          <section key={key} aria-label={label}
            onDragOver={(e) => { e.preventDefault(); setOver(key) }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); move(dragging, key) }}
            className={cn('flex w-64 shrink-0 flex-col rounded-lg bg-slate-50 p-2', over === key && 'ring-2 ring-primary/40')}>
            <div className="mb-2 flex items-center justify-between px-1">
              <StatusPill tone={tone} label={`${label} (${mine.length})`} />
              {renderSummary && <span className="text-xs text-slate-500">{renderSummary(mine)}</span>}
            </div>
            <div className="max-h-[60vh] min-h-24 space-y-2 overflow-y-auto">
              {mine.map((card) => (
                <div key={card.id} draggable={!busy} onDragStart={() => setDragging(card)} onDragEnd={() => { setDragging(null); setOver(null) }}
                  className="cursor-grab rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-xs">
                  {renderCard(card)}
                  <Select className="mt-2 h-8 text-xs" aria-label="Move to" disabled={busy} value={key} onChange={(e) => move(card, e.target.value)}>
                    {Object.entries(columns).map(([k, [, l]]) => <option key={k} value={k}>{l}</option>)}
                  </Select>
                </div>
              ))}
            </div>
          </section>
        )
      })}
      {losing && (
        <Modal title="Why was it lost?" onClose={() => setLosing(null)} size="sm"
          footer={<><Button variant="secondary" onClick={() => setLosing(null)}>Cancel</Button><Button disabled={!reason.trim()} onClick={() => { onMove(losing, 'lost', reason.trim()); setLosing(null) }}>Mark lost</Button></>}>
          <Field label="Reason" required htmlFor="board-lost"><Input id="board-lost" value={reason} maxLength={191} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Price, bought elsewhere" /></Field>
        </Modal>
      )}
    </div>
  )
}
