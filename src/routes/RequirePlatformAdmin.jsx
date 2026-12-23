import { Outlet } from 'react-router-dom'
import { useRole } from '@/hooks/useRole'
import { NoAccess } from '@/routes/RequirePermission'

/** Route guard for the platform console (/platform*). */
export default function RequirePlatformAdmin({ children }) {
  const { isPlatformAdmin } = useRole()
  if (!isPlatformAdmin) return <NoAccess description="The platform console is only for the platform operator." />
  return children ?? <Outlet />
}
