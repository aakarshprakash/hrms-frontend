import axios from 'axios'
import { useAuthStore } from '@/store/authStore'
import { requestStepUp } from '@/store/stepUpStore'

// Falls back to the relative '/api' path for local dev, where Vite's dev
// server proxies it to the backend (see vite.config.js) -- the browser never
// sees a cross-origin request there. In production, the frontend and
// backend are on different domains (Cloudflare Pages vs. shared hosting),
// so VITE_API_URL must point at the real backend, e.g. https://api.example.com/api.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
})

function readSession() {
  try {
    const stored = localStorage.getItem('hrms-auth')
    return stored ? JSON.parse(stored).state ?? {} : {}
  } catch {
    return {}
  }
}

api.interceptors.request.use((config) => {
  // Read the session fresh from storage each request so Zustand hydration isn't needed
  const state = readSession()
  if (state.token) {
    config.headers.Authorization = `Bearer ${state.token}`
  }
  // Platform admin acting inside an organisation ("support mode").
  if (state.supportCompanyId && !config.url?.startsWith('/platform')) {
    config.headers['X-Company-Id'] = String(state.supportCompanyId)
  }
  // Header business selection: branch-aware lists (GETs that carry a branch_id param, even an
  // empty one) also get business_id, which the API applies centrally to every branch-scoped query.
  // Detail and write requests never carry it, so a record outside the selection still opens.
  const method = (config.method ?? 'get').toLowerCase()
  if (state.activeBusinessId && method === 'get' && config.params && 'branch_id' in config.params && !('business_id' in config.params)) {
    config.params = { ...config.params, business_id: state.activeBusinessId }
  }
  return config
})

// Codes the API returns when the session itself is no longer usable.
const SESSION_ENDING_CODES = ['ACCOUNT_DISABLED', 'TENANT_SUSPENDED', 'NO_TENANT']

/** The error `code`, also when the request asked for a blob (file downloads). */
async function errorCode(error) {
  const data = error.response?.data
  if (data instanceof Blob && data.type?.includes('json')) {
    try { return JSON.parse(await data.text()).code } catch { return undefined }
  }
  return data?.code
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const status = error.response?.status
    const code = status === 403 || status === 401 ? await errorCode(error) : error.response?.data?.code

    // Signed in with a temporary password: not a logout. Flag the session so
    // ProtectedRoute sends the user to the change-password screen.
    if (status === 403 && code === 'PASSWORD_CHANGE_REQUIRED') {
      const { user, setUser } = useAuthStore.getState()
      if (user && !user.must_change_password) setUser({ ...user, must_change_password: true })
      return Promise.reject(error)
    }

    // The organisation requires 2FA and this user hasn't enrolled: not a logout.
    // ProtectedRoute sends them to the enrolment screen.
    if (status === 403 && code === 'TWO_FACTOR_SETUP_REQUIRED') {
      const { user, setUser } = useAuthStore.getState()
      if (user && (!user.two_factor_required || user.two_factor_enabled)) {
        setUser({ ...user, two_factor_required: true, two_factor_enabled: false })
      }
      return Promise.reject(error)
    }

    // Sensitive action: re-confirm identity, then retry the original request once
    // (same config, so blob downloads come back as blobs).
    const config = error.config
    if (status === 403 && code === 'STEP_UP_REQUIRED' && config && !config._stepUpRetried && config.url !== '/auth/confirm') {
      try {
        await requestStepUp()
      } catch {
        return Promise.reject(error)   // user cancelled: the caller sees the original 403
      }
      return api({ ...config, _stepUpRetried: true })
    }

    if (status === 401 || (status === 403 && SESSION_ENDING_CODES.includes(code))) {
      useAuthStore.getState().logout()   // also clears service-worker caches
      localStorage.removeItem('hrms-auth')
      const message = error.response.data?.message
      // Idle timeout: say why, also when the request was a blob download (no readable message).
      const reason = code === 'SESSION_IDLE_EXPIRED' && !message ? 'Signed out after 30 minutes of inactivity. Please sign in again.' : message
      if (code) sessionStorage.setItem('hrms-logout-reason', reason ?? '')
      if (!window.location.pathname.startsWith('/login')) {
        window.location.href = '/login'
      }
    }
    return Promise.reject(error)
  }
)

/** First human-readable message in an API error (validation or otherwise). */
export function apiError(err, fallback = 'Something went wrong. Please try again.') {
  const data = err?.response?.data
  if (data?.errors) {
    const first = Object.values(data.errors)[0]
    if (Array.isArray(first) && first[0]) return first[0]
  }
  return data?.message || fallback
}

export default api
