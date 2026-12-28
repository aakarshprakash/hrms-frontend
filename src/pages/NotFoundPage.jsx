import { NoAccess } from '@/routes/RequirePermission'

/** Unknown URL for a signed-in user. */
export default function NotFoundPage() {
  return <NoAccess title="Page not found" description="This page doesn’t exist or has moved. Check the address, or head back to the dashboard." />
}
