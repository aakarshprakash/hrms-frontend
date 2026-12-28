import { useEffect, useRef } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useRole } from '@/hooks/useRole'
import { settingsNavFor } from '@/lib/navigation'
import { cn } from '@/lib/utils'

/**
 * The settings area. On desktop the sidebar itself becomes the settings menu
 * (Sidebar's settings mode), so the page gets the full content width. Below
 * lg the sidebar is a drawer, so every settings page sits in a scrolling
 * strip above the page instead.
 */
export default function SettingsLayout() {
  const { can, hasFeature } = useRole()
  const items = settingsNavFor({ can, hasFeature }).flatMap((g) => g.items)
  const { pathname } = useLocation()
  const strip = useRef(null)

  // Phones: keep the current page visible in the scrolling strip (it's often far to the right).
  useEffect(() => {
    const row = strip.current
    const current = row?.querySelector('[aria-current="page"]')
    if (row && current && row.offsetParent) row.scrollLeft = current.offsetLeft - (row.clientWidth - current.offsetWidth) / 2
  }, [pathname])

  return (
    <>
      <nav aria-label="Settings pages" className="-mx-4 mb-5 border-b border-slate-200 px-4 md:-mx-6 md:px-6 lg:hidden">
        <div ref={strip} className="relative flex gap-1 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map((item) => (
            <NavLink key={item.to} to={item.to} end
              className={({ isActive }) => cn('whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium',
                isActive ? 'bg-white text-slate-900 shadow-xs ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800')}>
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      <div className="mx-auto w-full max-w-6xl">
        <Outlet />
      </div>
    </>
  )
}
