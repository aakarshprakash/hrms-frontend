import { useState } from 'react'
import { Copy, Download, Check } from 'lucide-react'
import { Button } from '@/components/ui/kit'
import { saveBlob } from '@/lib/api/payroll'

/** One-time display of recovery codes, with Copy / Download and an "I've saved these" check. */
export default function RecoveryCodes({ codes, onDone, doneLabel = 'Continue' }) {
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = codes.join('\n')

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch { /* clipboard blocked: the codes are still on screen to select */ }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">
        Keep these recovery codes somewhere safe. Each one signs you in once if you lose your phone.
        They won’t be shown again.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-sm text-slate-800">
        {codes.map((c) => <li key={c}>{c}</li>)}
      </ul>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
        <Button variant="secondary" size="sm" icon={Download}
          onClick={() => saveBlob(`PeopleNex recovery codes\n\n${text}\n`, 'peoplenex-recovery-codes.txt', 'text/plain')}>
          Download
        </Button>
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} className="h-4 w-4 rounded border-slate-300" />
        I’ve saved these codes
      </label>
      <Button className="w-full" disabled={!saved} onClick={onDone}>{doneLabel}</Button>
    </div>
  )
}
