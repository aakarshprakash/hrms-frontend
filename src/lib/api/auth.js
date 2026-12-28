import api from './axios'

export const authApi = {
  login: (data) => api.post('/auth/login', data),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  forgotPassword: (data) => api.post('/auth/forgot-password', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  register: (data) => api.post('/auth/register', data),
  changePassword: (data) => api.post('/auth/change-password', data),
  logoutAll: () => api.post('/auth/logout-all'),

  // Signed-in devices (own sessions)
  sessions: () => api.get('/auth/sessions'),
  revokeSession: (id) => api.delete(`/auth/sessions/${id}`),
  revokeOtherSessions: () => api.delete('/auth/sessions/others'),

  // Two-factor (TOTP)
  twoFactorChallenge: (data) => api.post('/auth/two-factor/challenge', data),   // { challenge_token, code | recovery_code }
  twoFactorSetup: () => api.post('/auth/two-factor/setup'),
  twoFactorConfirm: (data) => api.post('/auth/two-factor/confirm', data),       // { code }
  twoFactorRecoveryCodes: (data) => api.post('/auth/two-factor/recovery-codes', data), // { password }
  twoFactorDisable: (data) => api.delete('/auth/two-factor', { data }),         // { password, code }
  /** Step-up re-auth: { code } or { password }. */
  confirm: (data) => api.post('/auth/confirm', data),
}

/** The payload of an auth response, wrapped in `data` or not. */
export const payloadOf = (res) => res.data?.data ?? res.data ?? {}
