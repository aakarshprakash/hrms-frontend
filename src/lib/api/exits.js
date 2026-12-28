import api from './axios'

/** Exit & full-and-final settlement (managed from the employee screen). */
export const exitApi = {
  forEmployee: (employeeId) => api.get(`/employees/${employeeId}/exit`),
  initiate: (employeeId, data) => api.post(`/employees/${employeeId}/exit`, data),
  get: (id) => api.get(`/exits/${id}`),
  /** Exit details and/or `lines: [{ key, label, side, amount, reason }]`; the worksheet is recomputed. */
  update: (id, data) => api.put(`/exits/${id}`, data),
  submit: (id) => api.post(`/exits/${id}/submit`),
  approve: (id, data) => api.post(`/exits/${id}/approve`, data),
  reject: (id, data) => api.post(`/exits/${id}/reject`, data),
  cancel: (id, data) => api.post(`/exits/${id}/cancel`, data),
  markPaid: (id) => api.post(`/exits/${id}/mark-paid`),
  statementPdf: (id) => api.get(`/exits/${id}/statement`, { responseType: 'blob' }),
  letterPdf: (id, type) => api.get(`/exits/${id}/letter`, { params: { type }, responseType: 'blob' }),
  settings: () => api.get('/exit-settings'),
  updateSettings: (data) => api.put('/exit-settings', data),
}

/** PDFs need the session token, so they're fetched as blobs and saved locally. */
export async function downloadExitPdf(request, filename) {
  const res = await request
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
