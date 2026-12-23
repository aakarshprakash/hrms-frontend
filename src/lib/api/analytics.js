import api from './axios'

export const analyticsApi = {
  attendance: (params) => api.get('/analytics/attendance', { params }),
  employees: (params) => api.get('/analytics/employees', { params }),
}
