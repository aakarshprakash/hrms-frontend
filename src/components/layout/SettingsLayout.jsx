import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useRole } from '@/hooks/useRole'
import { settingsNavFor } from '@/lib/navigation'
import { cn } from '@/lib/utils'

/**
 * The settings area: its own menu of every configuration page beside the
 * page itself, so setup lives in one place instead of across the sidebar.
 * On small screens the menu becomes a scrolling strip above the page.
 */
export default function SettingsLayout() {
  const { can, hasFeature } = useRole()
  const groups = settingsNavFor({ can, hasFeature })
  const { pathname } = useLocation()
  const strip = useRef(null)

  // Phones: keep the current page visible in the scrolling strip (it's often far to the right).
  useEffect(() => {
    const row = strip.current
    const current = row?.querySelector('[aria-current="page"]')
    if (row && current && row.offsetParent) row.scrollLeft = current.offsetLeft - (row.clientWidth - current.offsetWidth) / 2
  }, [pathname])

  return (
    <div className="lg:flex lg:items-start lg:gap-8">
      <nav aria-label="Settings" className="-mx-4 mb-5 border-b border-slate-200 px-4 md:-mx-6 md:px-6 lg:sticky lg:top-0 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:mx-0 lg:mb-0 lg:w-56 lg:shrink-0 lg:border-b-0 lg:px-0">
        <h2 className="hidden px-2.5 pb-3 text-lg font-semibold tracking-tight text-slate-900 lg:block">Settings</h2>

        {/* Phone & tablet: every page in one scrolling row. */}
        <div ref={strip} className="relative flex gap-1 overflow-x-auto pb-2 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
          {groups.flatMap((g) => g.items).map((item) => (
            <NavLink key={item.to} to={item.to} end
              className={({ isActive }) => cn('whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium',
                isActive ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800')}>
              {item.label}
            </NavLink>
          ))}
        </div>

        {/* Desktop: grouped list. */}
        <div className="hidden space-y-5 lg:block">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="mb-1 px-2.5 text-xs font-medium text-fg-subtle">{group.label}</p>
              <div className="space-y-px">
                {group.items.map(({ to, label, icon: Icon }) => (
                  <NavLink key={to} to={to} end
                    className={({ isActive }) => cn('flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors',
                      isActive ? 'bg-white font-medium text-slate-900 shadow-xs ring-1 ring-slate-200' : 'text-slate-600 hover:bg-white/70 hover:text-slate-900')}>
                    {({ isActive }) => (
                      <>
                        <Icon size={15} className={isActive ? 'text-primary' : 'text-slate-400'} aria-hidden="true" />
                        <span className="truncate">{label}</span>
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </div>
      </nav>

      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  )
}
