import { useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'

/*
 * Picks up a new release without a hard refresh. An open tab looks for one every 15 minutes and when the
 * person comes back to it. When one is ready, AppShell loads it on the next page change (so nothing being
 * typed is lost) and offers a Refresh button meanwhile.
 */
const CHECK_EVERY = 15 * 60_000

let ready = false
const listeners = new Set()

export const useUpdateReady = () => useSyncExternalStore(
  (fn) => { listeners.add(fn); return () => listeners.delete(fn) },
  () => ready,
)

export function watchForUpdates() {
  registerSW({
    immediate: true,
    onNeedReload() {
      ready = true
      listeners.forEach((fn) => fn())
    },
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const check = () => { if (navigator.onLine) registration.update().catch(() => {}) } // offline or mid-deploy: the next check tries again
      setInterval(check, CHECK_EVERY)
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check() })
    },
  })

  // A page file from the previous release is gone from the server: load the new release, at most once a minute.
  window.addEventListener('vite:preloadError', (event) => {
    const last = Number(sessionStorage.getItem('update-reload') ?? 0)
    if (Date.now() - last < 60_000) return
    sessionStorage.setItem('update-reload', String(Date.now()))
    event.preventDefault()
    window.location.reload()
  })
}
