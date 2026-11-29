import { lazy, Suspense } from 'react'
import { Spinner } from '@/components/ui/Spinner'

/**
 * A route page loaded on demand, for pages that are big (rich-text editor, charts) or rarely
 * opened (platform billing, the shop punch device). Keeps the main bundle under the PWA
 * precache limit, so the app still works offline.
 */
export function lazyPage(load) {
  const Page = lazy(load)
  return function LazyPage(props) {
    return (
      <Suspense fallback={<div className="flex justify-center py-24"><Spinner className="h-8 w-8" /></div>}>
        <Page {...props} />
      </Suspense>
    )
  }
}
