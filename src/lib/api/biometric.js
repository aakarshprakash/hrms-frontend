import api from './axios'

export const biometricApi = {
  listBranches: () => api.get('/biometric-configs'),
  getConfig: (branchId) => api.get(`/branches/${branchId}/biometric-config`),
  saveConfig: (branchId, data) => api.put(`/branches/${branchId}/biometric-config`, data),
  sync: (branchId, data) => api.post(`/branches/${branchId}/biometric-config/sync`, data),
  logs: (branchId) => api.get(`/branches/${branchId}/biometric-config/logs`),
  /** Try the provider with these settings (or the saved ones) for today; stores nothing. */
  test: (branchId, data) => api.post(`/branches/${branchId}/biometric-config/test`, data ?? {}),
}
