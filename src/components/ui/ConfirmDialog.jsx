import { useEffect, useId } from 'react'
import { AlertTriangle, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/kit'
import { useFocusTrap } from '@/components/ui/useFocusTrap'

export default function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  isPending = false,
  onConfirm,
  onCancel,
  error,
  children,
}) {
  const panelRef = useFocusTrap()
  const titleId = useId()
  useEffect(() => {
    // Capture phase + stopPropagation: when opened over a Modal, Esc closes only this dialog.
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      if (!isPending) onCancel?.()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onCancel, isPending])
  // The server's reason when the action failed ("A paid payroll run can't be deleted…"), or a plain message.
  const errorText = !error ? null : typeof error === 'string' ? error
    : (error.response?.data?.message ?? error.message ?? 'Something went wrong. Please try again.')
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40" onClick={onCancel} />
      <div ref={panelRef} role="alertdialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="relative w-full max-w-md rounded-xl bg-white shadow-xl outline-none">
        <div className="flex items-start justify-between border-b px-5 py-4">
          <div className="flex items-start gap-3">
            <div className={cn('mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
              danger ? 'bg-rose-50 text-rose-600' : 'bg-amber-50 text-amber-600')}>
              <AlertTriangle size={16} />
            </div>
            <h2 id={titleId} className="pt-1.5 font-semibold text-slate-900">{title}</h2>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close" className="rounded p-1 text-slate-500 hover:bg-slate-100"><X size={16} /></button>
        </div>

        <div className="px-5 py-4">
          <p className="text-sm text-slate-600">{message}</p>
          {children}
          {errorText && (
            <p role="alert" className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{errorText}</p>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t px-5 py-4">
          <Button variant="secondary" onClick={onCancel} autoFocus>{cancelLabel}</Button>
          <Button variant={danger ? 'danger' : 'primary'} loading={isPending} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  )
}
