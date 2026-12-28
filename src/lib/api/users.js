import api from './axios'

export const userApi = {
  list: (params) => api.get('/users', { params }),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  remove: (id) => api.delete(`/users/${id}`),
  resetPassword: (id, data) => api.post(`/users/${id}/reset-password`, data),
  resetTwoFactor: (id) => api.post(`/users/${id}/two-factor/reset`),
  revokeSessions: (id) => api.post(`/users/${id}/revoke-sessions`),
  roles: () => api.get('/roles'),
}

export const aiApi = {
  insights: (params) => api.get('/ai/insights', { params }),
}
