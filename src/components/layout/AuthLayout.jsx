import logoIcon from '@/assets/brand/icon.png'
import AuthShowcase from './AuthShowcase'

/**
 * Shell for the signed-out screens: slanted brand panel on the left (desktop),
 * a floating card with the form on the right.
 */
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-canvas">
      <aside className="absolute inset-y-0 left-0 hidden w-[54%] overflow-hidden bg-brand-navy [clip-path:polygon(0_0,96%_0,85%_100%,0_100%)] lg:block">
        <AuthShowcase />
      </aside>

      <main className="relative flex min-h-screen items-center justify-center px-4 py-5 sm:px-6 lg:ml-[48%]">
        <div className="w-full max-w-[520px] rounded-xl border border-border bg-white p-7 shadow-sm sm:p-9">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white shadow-sm"><img src={logoIcon} alt="" className="h-7 w-7" /></span>
            <span className="text-xl font-bold tracking-tight text-slate-900">PeopleNex <span className="font-medium text-brand-blue">HRMS</span></span>
          </div>
          <h1 className="mt-7 text-[32px] font-bold leading-tight tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="mt-1.5 text-base text-slate-500">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {footer && <div className="mt-5 text-center text-sm text-slate-500">{footer}</div>}
          <p className="mt-6 text-center text-xs text-fg-subtle">© {new Date().getFullYear()} PeopleNex HRMS · Powered by Sysnac</p>
        </div>
      </main>
    </div>
  )
}
