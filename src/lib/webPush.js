import api from '@/lib/api/axios'

/**
 * Browser push through Firebase Cloud Messaging. Off (and invisible) unless every
 * VITE_FIREBASE_* value is set and the browser supports push. The Firebase SDK is
 * loaded only when push is actually used. Permission is asked only from a click.
 */
const env = import.meta.env
const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
}
const vapidKey = env.VITE_FIREBASE_VAPID_KEY
const TOKEN_KEY = 'hrms-web-push-token'
const SW_URL = '/firebase-messaging-sw.js'
const SW_SCOPE = '/firebase-cloud-messaging-push-scope'

export const webPushSupported = Boolean(Object.values(config).every(Boolean) && vapidKey
  && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window)

let messagingPromise
function messaging() {
  messagingPromise ??= (async () => {
    const [{ initializeApp, getApps }, { getMessaging, isSupported }] = await Promise.all([import('firebase/app'), import('firebase/messaging')])
    if (!(await isSupported())) return null
    return getMessaging(getApps()[0] ?? initializeApp(config))
  })()
  return messagingPromise
}

/** 'on' | 'off' | 'blocked' (the person denied permission in the browser). */
export function webPushState() {
  if (!webPushSupported) return 'off'
  if (Notification.permission === 'denied') return 'blocked'
  return Notification.permission === 'granted' && localStorage.getItem(TOKEN_KEY) ? 'on' : 'off'
}

/** From a click: ask permission, get this browser's FCM token and register it for the signed-in person. */
export async function enableWebPush() {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notifications are blocked for this site. Allow them in the browser’s site settings, then try again.')
  const m = await messaging()
  if (!m) throw new Error('This browser doesn’t support push notifications.')
  const { getToken } = await import('firebase/messaging')
  const registration = await navigator.serviceWorker.register(SW_URL, { scope: SW_SCOPE })
  const token = await getToken(m, { vapidKey, serviceWorkerRegistration: registration })
  if (!token) throw new Error('Couldn’t get a push token from this browser.')
  await api.post('/me/devices', { token, platform: 'web', device_name: browserName() })
  localStorage.setItem(TOKEN_KEY, token)
}

/** Stop push to this browser: tell the server (while still signed in), then drop the token at FCM. */
export async function disableWebPush() {
  const token = localStorage.getItem(TOKEN_KEY)
  if (!token) return
  await api.delete('/me/devices', { data: { token } }).catch(() => { /* signed out already: deleting at FCM below still stops it */ })
  await forgetWebPush()
}

/** Local half of disableWebPush, safe after the session is gone: FCM then reports the token dead and the server prunes it. */
export async function forgetWebPush() {
  if (!localStorage.getItem(TOKEN_KEY)) return
  localStorage.removeItem(TOKEN_KEY)
  try {
    const m = await messaging()
    if (m) await (await import('firebase/messaging')).deleteToken(m)
  } catch { /* offline: the token stays until FCM expires it */ }
}

/**
 * Messages the push service worker posts while the app is visible (and taps on
 * system notifications when a window is already open). Returns the unsubscribe.
 */
export function onWebPush({ onMessage, onOpen }) {
  if (!webPushSupported) return () => {}
  const handler = (event) => {
    if (event.data?.type === 'peoplenex-push') onMessage?.(event.data)
    if (event.data?.type === 'peoplenex-push-open' && event.data.link) onOpen?.(event.data.link)
  }
  navigator.serviceWorker.addEventListener('message', handler)
  navigator.serviceWorker.startMessages()
  return () => navigator.serviceWorker.removeEventListener('message', handler)
}

function browserName() {
  const ua = navigator.userAgent
  const name = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  return `${name} on ${navigator.platform || 'web'}`.slice(0, 120)
}
