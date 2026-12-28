import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import SubscriptionBanner from './SubscriptionBanner'
import { useUpdateReady } from '@/lib/appUpdate'

// Below Tailwind's lg breakpoint the sidebar is an overlay drawer, so it starts closed there.
const isDesktop = () => window.innerWidth >= 1024

export default function AppShell() {
  const [sidebarOpen, setSidebarOpen] = useState(isDesktop)
  const { pathname } = useLocation()
  const [lastPath, setLastPath] = useState(pathname)

  // A new release is ready: load it when the person moves to another page.
  const updateReady = useUpdateReady()
  const shownPath = useRef(pathname)
  useEffect(() => {
    if (shownPath.current !== pathname && updateReady) window.location.reload()
    shownPath.current = pathname
  }, [pathname, updateReady])

  // Close the phone drawer on any route change (state adjusted during render, no effect needed).
  if (pathname !== lastPath) {
    setLastPath(pathname)
    if (!isDesktop()) setSidebarOpen(false)
  }

  return (
    <div className="flex h-screen overflow-hidden bg-canvas">
      <Sidebar open={sidebarOpen} onToggle={() => setSidebarOpen((v) => !v)} />

      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        <Topbar onMenuClick={() => setSidebarOpen((v) => !v)} />
        <SubscriptionBanner />
        {updateReady && (
          <div role="status" className="flex items-center justify-center gap-3 border-b border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-900">
            A new version of PeopleNex is ready.
            <button type="button" onClick={() => window.location.reload()} className="font-semibold underline underline-offset-2 hover:no-underline">Refresh now</button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1480px] p-4 md:p-6 lg:px-8">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  )
}
