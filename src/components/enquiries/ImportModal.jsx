import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Download, Upload } from 'lucide-react'
import { enquiryApi } from '@/lib/api/enquiries'
import { apiError } from '@/lib/api/axios'
import { saveBlob } from '@/lib/api/payroll'
import { SOURCES } from '@/lib/enquiries'
import { Button, ErrorBanner, Field, Input, Modal, Select, fieldClass } from '@/components/ui/kit'

const TEMPLATE = 'Name,Phone,Source,Campaign,Requirement,Handled by\nAnita Rao,9800000001,Walk-in,Onam offer,Wants a test ride,EMP0001\n'

/** Upload an Excel or CSV file of enquiries, including Facebook and Instagram lead exports. */
export default function ImportModal({ branchId, onClose, onImported }) {
  const [form, setForm] = useState({ file: null, source: '', campaign: '' })
  const upload = useMutation({
    mutationFn: () => {
      const fd = new FormData()
      for (const [k, v] of Object.entries({ ...form, branch_id: branchId })) if (v) fd.append(k, v)
      return enquiryApi.import(fd).then((r) => r.data.data)
    },
    onSuccess: onImported,
  })
  const result = upload.data

  return (
    <Modal title="Import enquiries" subtitle="Excel (.xlsx) or CSV, up to 2,000 rows." onClose={onClose} size="lg"
      footer={result ? <Button onClick={onClose}>Done</Button>
        : <><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Upload} loading={upload.isPending} disabled={!form.file} onClick={() => upload.mutate()}>Import</Button></>}>
      {result ? (
        <div className="space-y-3 text-sm text-slate-700" role="status">
          <p className="text-base font-semibold text-slate-900">{result.imported} imported</p>
          {result.existing > 0 && <p>{result.existing} left out: already in, or repeated in the file.</p>}
          {result.skipped > 0 && <p>{result.skipped} could not be imported:</p>}
          {result.errors.length > 0 && <ul className="max-h-60 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-3">{result.errors.map((e) => <li key={e.row}><span className="font-medium">Row {e.row}:</span> {e.message}</li>)}</ul>}
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">The first row needs headings, with at least Name and Phone. Put an employee code under “Handled by”; rows without one go to the next person in turn, or to you.</p>
          <Button variant="secondary" size="sm" icon={Download} onClick={() => saveBlob(TEMPLATE, 'enquiries-template.csv', 'text/csv')}>Download template</Button>
          <Field label="File" required htmlFor="import-file"><input id="import-file" type="file" accept=".xlsx,.xls,.csv" className={fieldClass} onChange={(e) => setForm((f) => ({ ...f, file: e.target.files[0] ?? null }))} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Source for every row" htmlFor="import-source"><Select id="import-source" value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}><option value="">As in the file</option>{Object.entries(SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
            <Field label="Campaign for every row" htmlFor="import-campaign"><Input id="import-campaign" value={form.campaign} maxLength={120} placeholder="As in the file" onChange={(e) => setForm((f) => ({ ...f, campaign: e.target.value }))} /></Field>
          </div>
          <ErrorBanner error={upload.error} message={upload.error ? apiError(upload.error) : undefined} />
        </div>
      )}
    </Modal>
  )
}
