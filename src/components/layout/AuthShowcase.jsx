import { CalendarCheck2, CheckCircle2, Coins, MapPin, Fingerprint, Building2, Check } from 'lucide-react'
import logoIcon from '@/assets/brand/icon.png'

const FEATURES = [
  { icon: CalendarCheck2, text: 'Attendance & Time Tracking' },
  { icon: CheckCircle2, text: 'Leave & Approvals' },
  { icon: Coins, text: 'Payroll (PF, ESI, PT, TDS)' },
  { icon: MapPin, text: 'Geo-fenced Mobile Punch' },
  { icon: Fingerprint, text: 'Biometric Integration' },
  { icon: Building2, text: 'Multi-Branch Management' },
]

const BARS = [38, 52, 46, 70, 58, 80, 64, 74]

/** Static laptop + phone illustration of the product; purely decorative. */
function Devices() {
  return (
    <div aria-hidden="true" className="relative mt-auto hidden w-full max-w-[520px] pb-6 [@media(min-height:800px)]:block">
      <div className="rounded-t-xl border-[5px] border-b-0 border-slate-800 bg-slate-800 shadow-2xl">
        <div className="flex h-[190px] overflow-hidden rounded-t-md bg-white">
          <div className="w-[17%] space-y-2.5 bg-[#101a4a] p-2.5">
            <span className="block h-2.5 w-3/4 rounded bg-white/80" />
            {[0, 1, 2, 3, 4].map((i) => <span key={i} className="block h-1.5 w-full rounded bg-white/20" />)}
          </div>
          <div className="flex-1 bg-slate-50 p-3">
            <p className="text-2xs font-semibold text-slate-800">Dashboard</p>
            <div className="mt-2 grid grid-cols-3 gap-2 pr-16">
              {[['46', 'Present', 'text-emerald-600'], ['3', 'On Leave', 'text-indigo-600'], ['4', 'Late', 'text-amber-600']].map(([v, l, c]) => (
                <div key={l} className="rounded-md bg-white px-2 py-1.5 shadow-xs">
                  <p className={`text-sm font-bold leading-none ${c}`}>{v}</p>
                  <p className="mt-1 text-[8px] text-slate-500">{l}</p>
                </div>
              ))}
            </div>
            <div className="mt-2.5 flex h-[78px] items-end gap-1.5 rounded-md bg-white px-2.5 pb-2 shadow-xs">
              {BARS.map((h, i) => <span key={i} className="flex-1 rounded-t bg-blue-300" style={{ height: `${h}%` }} />)}
            </div>
          </div>
        </div>
      </div>
      <div className="mx-[-3%] h-2 rounded-b-xl bg-slate-300" />

      <div className="absolute -top-6 right-2 w-[118px] rounded-[22px] border-[5px] border-slate-900 bg-white p-3 shadow-2xl">
        <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-slate-800" />
        <div className="flex items-center justify-center gap-1 text-[9px] font-bold text-slate-800">
          <img src={logoIcon} alt="" className="h-3.5 w-3.5" />PeopleNex
        </div>
        <span className="mx-auto mt-3 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white"><Check size={18} strokeWidth={3} /></span>
        </span>
        <p className="mt-2 text-center text-2xs font-bold text-slate-800">Punched In</p>
        <p className="text-center text-[8px] text-slate-400">Today, 09:02 AM</p>
        <span className="mt-2.5 block rounded-md bg-blue-700 py-1.5 text-center text-[8px] font-semibold text-white">Punch Out</span>
      </div>
    </div>
  )
}

/** Brand panel shown beside the sign-in card on desktop. */
export default function AuthShowcase() {
  return (
    <div className="relative flex h-full flex-col p-10 pr-[17%] text-white xl:p-16 xl:pr-[17%]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-lg"><img src={logoIcon} alt="" className="h-7 w-7" /></span>
          <span className="text-xl font-bold tracking-tight">PeopleNex <span className="font-normal text-white/70">HRMS</span></span>
        </div>
        <span className="hidden items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-sm font-medium xl:inline-flex">
          All-in-one HRMS
        </span>
      </div>

      <h2 className="mt-12 text-4xl font-bold leading-[1.12] tracking-tight xl:text-[46px]">
        People, time and pay — one place for <span className="text-brand-teal">every branch.</span>
      </h2>
      <p className="mt-5 max-w-xl text-base leading-relaxed text-white/75 xl:text-lg">
        A modern, branch-ready HRMS to manage your people, attendance, leaves, approvals and payroll effortlessly.
      </p>

      <ul className="mt-9 grid max-w-2xl grid-cols-2 gap-x-6 gap-y-5 xl:grid-cols-3">
        {FEATURES.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-center gap-3 text-sm leading-snug text-white/90">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15"><Icon size={20} /></span>
            {text}
          </li>
        ))}
      </ul>

      <Devices />
    </div>
  )
}
