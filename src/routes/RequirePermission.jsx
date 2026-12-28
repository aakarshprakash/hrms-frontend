import { Link, Outlet } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'
import { useRole } from '@/hooks/useRole'
import { Card } from '@/components/ui/kit'

/** Shown instead of a page the user's role doesn't cover. */
export function NoAccess({ title = 'No access', description = 'Your role doesn’t include this page. Ask your administrator if you need it.' }) {
  return (
    <div className="py-10">
      <Card className="mx-auto max-w-lg text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500 ring-8 ring-slate-50"><ShieldOff size={20} /></div>
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
        <Link to="/dashboard" className="mt-4 inline-flex h-9 items-center rounded-lg bg-blue-600 px-4 text-sm font-medium text-white hover:bg-blue-700">Go to dashboard</Link>
      </Card>
    </div>
  )
}

/**
 * Route guard: any one of `perms` grants access (same rule as the sidebar in lib/navigation.js).
 * The API still enforces permissions; this only stops the page from opening by URL.
 * Use as a layout route (renders <Outlet/>) or wrap `children`.
 */
export default function RequirePermission({ perms, children }) {
  const { can } = useRole()
  if (!can(...perms)) return <NoAccess />
  return children ?? <Outlet />
}
