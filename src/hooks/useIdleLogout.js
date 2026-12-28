import { useCallback, useEffect, useRef, useState } from 'react'
import api from '@/lib/api/axios'
import { authApi } from '@/lib/api/auth'
import { useAuthStore } from '@/store/authStore'

const ACTIVITY_KEY = 'hrms-last-activity'   // shared by every tab, so activity in one keeps the others alive
const AUTH_KEY = 'hrms-auth'                 // the persisted auth store
const WARN_BEFORE_MS = 2 * 60 * 1000
const WRITE_EVERY_MS = 5 * 1000             // pointermove/scroll fire constantly; storage writes don't need to
const SERVER_TOUCH_MS = 60 * 1000           // keep the server's last_used_at within a minute of real activity
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']

// Any successful API call refreshes the token's last_used_at on the server.
let lastServerTouch = Date.now()
api.interceptors.response.use((response) => {
  lastServerTouch = Date.now()
  return response
})

const readActivity = () => Number(localStorage.getItem(ACTIVITY_KEY)) || 0
const onKiosk = () => window.location.pathname.startsWith('/kiosk')

export const idleLogoutMessage = (minutes) => `Signed out after ${minutes} minutes of inactivity. Please sign in again.`

/**
 * Client side of the web idle timeout (the server enforces it too, see EnforceIdleTimeout):
 * warns 2 minutes before, then signs out. Returns the seconds left while the warning shows.
 */
export function useIdleLogout() {
  const token = useAuthStore((s) => s.token)
  const idleMinutes = useAuthStore((s) => s.user?.session_idle_minutes) || 30
  const idleMs = idleMinutes * 60 * 1000
  const [secondsLeft, setSecondsLeft] = useState(null)
  const warningRef = useRef(false)
  const lastWriteRef = useRef(0)
  const signingOutRef = useRef(false)

  const touch = useCallback(() => {
    const now = Date.now()
    lastWriteRef.current = now
    localStorage.setItem(ACTIVITY_KEY, String(now))
    if (now - lastServerTouch > SERVER_TOUCH_MS) {
      lastServerTouch = now
      authApi.me().catch(() => { /* a 401 is handled by the axios interceptor */ })
    }
  }, [])

  const signOut = useCallback(async (reason) => {
    if (signingOutRef.current || !useAuthStore.getState().token) return
    signingOutRef.current = true
    // End the token on the server first (shared PCs), briefly, so a page change can't cancel it.
    await api.post('/auth/logout', null, { timeout: 3000 })
      .catch(() => { /* already expired or offline: the server's idle check ends it */ })
    if (reason) sessionStorage.setItem('hrms-logout-reason', reason)
    useAuthStore.getState().logout()   // other tabs follow through the storage event
    window.location.href = '/login'
  }, [])

  // Returns false once it has signed the user out.
  const check = useCallback(() => {
    if (onKiosk()) return true
    const left = readActivity() + idleMs - Date.now()
    if (left <= 0) {
      signOut(idleLogoutMessage(idleMinutes))
      return false
    }
    const warn = left <= WARN_BEFORE_MS
    warningRef.current = warn
    setSecondsLeft(warn ? Math.ceil(left / 1000) : null)
    return true
  }, [idleMs, idleMinutes, signOut])

  // A fresh sign-in starts a fresh idle window (the stored time may be from an earlier session).
  useEffect(() => useAuthStore.subscribe((s, prev) => {
    if (s.token && s.token !== prev.token) touch()
  }), [touch])

  useEffect(() => {
    if (!token) return undefined
    if (!readActivity()) touch()

    const onActivity = () => {
      // While the warning shows, only "Stay signed in" (or activity in another tab) counts.
      if (warningRef.current || onKiosk() || Date.now() - lastWriteRef.current < WRITE_EVERY_MS) return
      if (check()) touch()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible' && check()) onActivity()
    }
    const onStorage = (e) => {
      if (e.key === ACTIVITY_KEY) { check(); return }
      // Signed out in another tab: follow it.
      if (e.key === AUTH_KEY || e.key === null) {
        let other = null
        try { other = e.newValue ? JSON.parse(e.newValue).state?.token : null } catch { /* unreadable: treat as signed out */ }
        if (!other) {
          if (readActivity() + idleMs <= Date.now()) sessionStorage.setItem('hrms-logout-reason', idleLogoutMessage(idleMinutes))
          useAuthStore.getState().logout()
          window.location.href = '/login'
        }
      }
    }

    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, onActivity, { passive: true }))
    document.addEventListener('scroll', onActivity, { passive: true, capture: true })   // inner scroll areas too
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('storage', onStorage)
    const timer = window.setInterval(check, 1000)

    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, onActivity))
      document.removeEventListener('scroll', onActivity, { capture: true })
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('storage', onStorage)
      window.clearInterval(timer)
      warningRef.current = false
    }
  }, [token, check, touch, idleMs, idleMinutes])

  const stay = useCallback(async () => {
    try {
      await authApi.me()   // refreshes the server-side last_used_at
    } catch {
      return              // 401: the axios interceptor signs out
    }
    touch()
    check()
  }, [touch, check])

  return { secondsLeft: token ? secondsLeft : null, stay, signOut: () => signOut() }
}
