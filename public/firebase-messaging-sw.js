/*
 * Web push (Firebase Cloud Messaging). Registered by src/lib/webPush.js under its own
 * scope, so it lives beside the PWA (Workbox) service worker without touching its
 * offline caching. Plain Push API -- no Firebase script needed here: FCM delivers
 * { notification: { title, body }, data: { event, link } }.
 */
self.addEventListener('push', (event) => {
  let payload = {}
  try { payload = event.data ? event.data.json() : {} } catch { /* not JSON: show a generic notice */ }
  const title = payload.notification?.title || 'PeopleNex'
  const body = payload.notification?.body || ''
  const data = payload.data || {}

  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    // App open and visible: let the page show it in-app (toast + bell refresh) instead of a system popup.
    const visible = windows.filter((w) => w.visibilityState === 'visible')
    if (visible.length) {
      visible.forEach((w) => w.postMessage({ type: 'peoplenex-push', title, body, data }))
      return undefined
    }
    return self.registration.showNotification(title, {
      body, data, icon: '/pwa-192x192.png', badge: '/pwa-192x192.png', tag: data.event || undefined,
    })
  }))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.link || '/', self.location.origin)
  if (url.origin !== self.location.origin) return // only ever open our own pages
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const open = windows.find((w) => 'focus' in w)
    if (open) {
      open.postMessage({ type: 'peoplenex-push-open', link: url.pathname + url.search })
      return open.focus()
    }
    return self.clients.openWindow(url.href)
  }))
})
