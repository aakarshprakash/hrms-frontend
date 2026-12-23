import { useCallback, useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { CheckCircle2, Delete, LogIn, LogOut, XCircle } from 'lucide-react'
import { dateLabel } from '@/lib/format'

/*
 * The shop punch page: opened on a shared phone or tablet at the counter. Paired once with the
 * code from Settings → Shop punch devices; then staff type their employee code and PIN to punch
 * in or out (the server decides which). It has its own HTTP client and never touches anyone's
 * login: the device token below can punch for one branch and nothing else.
 */

const TOKEN_KEY = 'pnx-kiosk-token'
const kiosk = axios.create({ baseURL: import.meta.env.VITE_API_URL || '/api', headers: { Accept: 'application/json' } })
const read = () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } }
const write = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY) } catch { /* private mode */ } }
// Inline so the app's global input styles (white field) can't override the dark kiosk fields.
const DARK_INPUT = { backgroundColor: '#1e293b', color: '#ffffff' }
const message = (e, fallback) => e?.response?.data?.message ?? (e?.response ? fallback : 'No internet connection. Check the Wi-Fi and try again.')

export default function KioskPage() {
  const [token, setToken] = useState(read)
  const [info, setInfo] = useState(null)
  const [error, setError] = useState(null)

  const forget = useCallback((why) => { write(null); setToken(null); setInfo(null); setError(why) }, [])

  useEffect(() => {
    if (!token) return
    kiosk.get('/kiosk/status', { headers: { Authorization: `Kiosk ${token}` } })
      .then((r) => setInfo(r.data.data))
      .catch((e) => (e?.response?.status === 401 ? forget(message(e, 'This device was removed.')) : setError(message(e, 'Could not reach PeopleNex.'))))
  }, [token, forget])

  return (
    <div className="flex min-h-screen flex-col bg-slate-900 text-white">
      {!token ? (
        <Pair notice={error} onPaired={(t, i) => { write(t); setToken(t); setInfo(i); setError(null) }} />
      ) : !info ? (
        <div className="flex flex-1 items-center justify-center px-6 text-center text-slate-300">{error ?? 'Starting…'}</div>
      ) : (
        <Punch token={token} info={info} onRevoked={forget} />
      )}
    </div>
  )
}

function Pair({ notice, onPaired }) {
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get('code') ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(notice)
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const r = await kiosk.post('/kiosk/pair', { code })
      onPaired(r.data.data.token, r.data.data)
      window.history.replaceState(null, '', '/kiosk')
    } catch (err) {
      setError(message(err, 'That code didn’t work.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-5 px-6">
      <div>
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-300">PeopleNex</p>
        <h1 className="mt-1 text-2xl font-bold">Set up this shop punch device</h1>
        <p className="mt-2 text-sm text-slate-300">Ask your admin for the pairing code (Settings → Shop punch devices).</p>
      </div>
      <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={12} autoFocus placeholder="PAIRING CODE"
        style={DARK_INPUT} className="rounded-xl border border-slate-600 px-4 py-4 text-center font-mono text-2xl tracking-[0.3em] outline-none focus:border-blue-400" />
      {error && <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{error}</p>}
      <button disabled={busy || code.replace(/\W/g, '').length < 8} className="rounded-xl bg-blue-600 py-4 text-lg font-semibold disabled:opacity-50">
        {busy ? 'Pairing…' : 'Pair device'}
      </button>
    </form>
  )
}

function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  return now
}

function Punch({ token, info, onRevoked }) {
  const now = useClock()
  const [code, setCode] = useState('')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null) // { ok, title, text, direction }
  const codeRef = useRef(null)
  const timer = useRef(null)

  const reset = useCallback(() => { setCode(''); setPin(''); setResult(null); codeRef.current?.focus() }, [])
  useEffect(() => () => clearTimeout(timer.current), [])

  const show = (r) => { setResult(r); clearTimeout(timer.current); timer.current = setTimeout(reset, r.ok ? 4000 : 5000) }

  const punch = async () => {
    if (busy || !code.trim() || pin.length !== 6) return
    setBusy(true)
    try {
      const r = await kiosk.post('/kiosk/punch', { employee_code: code.trim(), pin }, { headers: { Authorization: `Kiosk ${token}` } })
      const d = r.data.data
      show({ ok: true, direction: d.direction, title: r.data.message,
        text: `${d.direction === 'in' ? 'In' : 'Out'} at ${new Date(d.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}` })
    } catch (e) {
      if (e?.response?.status === 401) return onRevoked(message(e, 'This device was removed.'))
      setPin('')
      show({ ok: false, title: 'Not punched', text: message(e, 'Something went wrong. Try again.') })
    } finally {
      setBusy(false)
    }
  }

  const press = (k) => {
    if (k === 'del') return setPin((p) => p.slice(0, -1))
    if (k === 'ok') return punch()
    setPin((p) => (p.length < 6 ? p + k : p))
  }

  return (
    <>
      <header className="flex items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <p className="truncate font-semibold">{info.company?.name}</p>
          <p className="truncate text-sm text-slate-400">{info.branch?.name} · {info.device?.name}</p>
        </div>
        <div className="text-right">
          <p className="whitespace-nowrap text-xl font-bold tabular-nums sm:text-2xl">{now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</p>
          <p className="text-xs text-slate-400">{dateLabel(now, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-5 pb-8">
        {result ? (
          <button onClick={reset} className={`flex flex-col items-center gap-3 rounded-3xl px-6 py-10 text-center ${result.ok ? 'bg-emerald-600' : 'bg-rose-600'}`}>
            {result.ok ? (result.direction === 'out' ? <LogOut size={56} /> : <LogIn size={56} />) : <XCircle size={56} />}
            <p className="text-2xl font-bold">{result.title}</p>
            <p className="text-lg text-white/85">{result.text}</p>
            {result.ok && <CheckCircle2 className="text-white/70" />}
          </button>
        ) : (
          <>
            <label className="text-sm font-medium text-slate-300" htmlFor="code">Employee code</label>
            <input id="code" ref={codeRef} autoFocus value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoComplete="off"
              autoCapitalize="characters" placeholder="e.g. STF026" enterKeyHint="next"
              style={DARK_INPUT} className="rounded-xl border border-slate-600 px-4 py-3.5 text-center text-2xl font-semibold tracking-wider outline-none focus:border-blue-400" />
            <div className="flex justify-center gap-3 py-2" aria-label={`PIN, ${pin.length} digits`}>
              {Array.from({ length: 6 }, (_, i) => (
                <span key={i} className={`h-4 w-4 rounded-full ${i < pin.length ? 'bg-white' : 'bg-slate-600'}`} />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map((k) => (
                <button key={k} onClick={() => press(k)} disabled={busy || (k === 'ok' && (pin.length !== 6 || !code.trim()))}
                  className={`flex h-16 items-center justify-center rounded-2xl text-2xl font-semibold transition active:scale-95 disabled:opacity-40 ${
                    k === 'ok' ? 'bg-blue-600 text-lg' : k === 'del' ? 'bg-slate-800 text-slate-300' : 'bg-slate-800'}`}
                  aria-label={k === 'del' ? 'Delete' : k === 'ok' ? 'Punch' : k}>
                  {k === 'del' ? <Delete /> : k === 'ok' ? (busy ? '…' : 'Punch') : k}
                </button>
              ))}
            </div>
            <p className="text-center text-xs text-slate-500">Forgot your PIN? Set a new one in the PeopleNex app (Me → Punch PIN) or ask your manager.</p>
          </>
        )}
      </main>
    </>
  )
}
