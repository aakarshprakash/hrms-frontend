import api from './axios'

export const enquiryApi = {
  settings: () => api.get('/enquiries/settings'),
  saveSettings: (data) => api.put('/enquiries/settings', data),
  list: (params) => api.get('/enquiries', { params }),
  staff: () => api.get('/enquiries/staff'),
  campaigns: () => api.get('/enquiries/campaigns'),
  get: (id) => api.get(`/enquiries/${id}`),
  create: (data) => api.post('/enquiries', data),
  update: (id, data) => api.put(`/enquiries/${id}`, data),
  transfer: (data) => api.post('/enquiries/transfer', data),
  giveBack: (employeeId) => api.post('/enquiries/give-back', { employee_id: employeeId }),
  report: (params) => api.get('/enquiries/report', { params }),
  performance: (params) => api.get('/enquiries/performance', { params }),
  export: (params) => api.get('/enquiries/export', { params, responseType: 'blob' }),
  import: (formData) => api.post('/enquiries/import', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  deals: (params) => api.get('/enquiries/deals', { params }),
  addDeal: (id, data) => api.post(`/enquiries/${id}/deals`, data),
  updateDeal: (id, data) => api.put(`/enquiries/deals/${id}`, data),
}
