import api from './axios'

export const salaryApi = {
  listComponents: (params) => api.get('/salary-components', { params }),
  createComponent: (data) => api.post('/salary-components', data),
  updateComponent: (id, data) => api.put(`/salary-components/${id}`, data),
  deleteComponent: (id) => api.delete(`/salary-components/${id}`),

  listStructures: (params) => api.get('/salary-structures', { params }),
  createStructure: (data) => api.post('/salary-structures', data),
  updateStructure: (id, data) => api.put(`/salary-structures/${id}`, data),
  deleteStructure: (id) => api.delete(`/salary-structures/${id}`),

  /** A branch's staff with their pay lines, and setting many monthly salaries at once (100 lines at most). */
  listStaff: (params) => api.get('/staff-salaries', { params }),
  saveStaff: (data) => api.post('/staff-salaries', data),
  staffTemplate: (params) => api.get('/staff-salaries/template', { params, responseType: 'blob' }),
  /** Reads a filled-in sheet; saves nothing. */
  readStaffFile: (formData) => api.post('/staff-salaries/read-file', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),

  listStatutory: (params) => api.get('/statutory-rules', { params }),
  statutoryDefaults: (params) => api.get('/statutory-rules/defaults', { params }),
  createStatutory: (data) => api.post('/statutory-rules', data),
  updateStatutory: (id, data) => api.put(`/statutory-rules/${id}`, data),
  deleteStatutory: (id) => api.delete(`/statutory-rules/${id}`),
}

export const payrollApi = {
  listRuns: (params) => api.get('/payroll-runs', { params }),
  createRun: (data) => api.post('/payroll-runs', data),
  getRun: (id) => api.get(`/payroll-runs/${id}`),
  deleteRun: (id) => api.delete(`/payroll-runs/${id}`),
  triggerRun: (id) => api.post(`/payroll-runs/${id}/run`),
  finalizeRun: (id) => api.post(`/payroll-runs/${id}/finalize`),
  /** `reason` is required by the API once the bank file has been exported (BANK_FILE_EXPORTED). */
  reopenRun: (id, reason) => api.post(`/payroll-runs/${id}/reopen`, { reason }),
  markPaid: (id, data) => api.post(`/payroll-runs/${id}/mark-paid`, data),
  /** Send published payslips again (app / WhatsApp / SMS / email, as chosen in notification settings). */
  sendPayslips: (id, data) => api.post(`/payroll-runs/${id}/send-payslips`, data ?? {}),
  runStatus: (id) => api.get(`/payroll-runs/${id}/status`),
  previewRun: (id) => api.get(`/payroll-runs/${id}/preview`),
  /** Bulk salary sheet in the bank's layout (format: 'xlsx') or the signed request letter (format: 'pdf'). */
  bankExport: (id, params) => api.get(`/payroll-runs/${id}/bank-export`, { params, responseType: 'blob' }),
  /** Salary register: one row per employee, a column per earning and deduction (CSV). */
  register: (id) => api.get(`/payroll-runs/${id}/register`, { responseType: 'blob' }),
  /** Last month's net / gross / LOP days per employee, keyed by employee id. */
  variance: (id) => api.get(`/payroll-runs/${id}/variance`),
  summary: (params) => api.get('/payroll/summary', { params }),

  listAdjustments: (runId) => api.get(`/payroll-runs/${runId}/adjustments`),
  createAdjustment: (runId, data) => api.post(`/payroll-runs/${runId}/adjustments`, data),
  bulkCreateAdjustment: (runId, data) => api.post(`/payroll-runs/${runId}/adjustments/bulk`, data),
  updateAdjustment: (id, data) => api.put(`/payroll-adjustments/${id}`, data),
  deleteAdjustment: (id) => api.delete(`/payroll-adjustments/${id}`),

  listPayslips: (params) => api.get('/payslips', { params }),
  getPayslip: (id) => api.get(`/payslips/${id}`),
  // API auth is a Bearer token, not a cookie, so a plain <a href> to this
  // path can't authenticate — fetch it as a blob instead (see openPayslipPdf).
  fetchPayslipPdf: (id) => api.get(`/payslips/${id}/pdf`, { responseType: 'blob' }),
}

/** Payroll groups: split a branch's staff into groups that are paid in their own runs. */
export const payrollGroupApi = {
  list: (params) => api.get('/payroll-groups', { params }),
  create: (data) => api.post('/payroll-groups', data),
  update: (id, data) => api.put(`/payroll-groups/${id}`, data),
  remove: (id) => api.delete(`/payroll-groups/${id}`),
  members: (id) => api.get(`/payroll-groups/${id}/members`),
  /** `{ employee_ids: [...] }` or `{ department_id }` -- moves them out of any other group. */
  addMembers: (id, data) => api.post(`/payroll-groups/${id}/members`, data),
  removeMembers: (id, employeeIds) => api.delete(`/payroll-groups/${id}/members`, { data: { employee_ids: employeeIds } }),
}

export const loanApi = {
  list: (params) => api.get('/loans', { params }),
  get: (id) => api.get(`/loans/${id}`),
  quote: (data) => api.post('/loans/quote', data),
  create: (data) => api.post('/loans', data),
  update: (id, data) => api.put(`/loans/${id}`, data),
  repay: (id, data) => api.post(`/loans/${id}/repay`, data),
}

/** Salary advance requests: employees ask, the branch's approval flow decides (it becomes an advance payroll recovers). */
export const advanceApi = {
  list: (params) => api.get('/salary-advances', { params }),
  request: (data) => api.post('/salary-advances', data),
  cancel: (id) => api.post(`/salary-advances/${id}/cancel`),
  approve: (id, data) => api.post(`/salary-advances/${id}/approve`, data),
  reject: (id, data) => api.post(`/salary-advances/${id}/reject`, data),
}

/** Monthly incentives: HR enters lines, the branch's approval flow approves, payroll pays the approved ones. */
export const incentiveApi = {
  list: (params) => api.get('/incentives', { params }),
  create: (data) => api.post('/incentives', data),
  remove: (id) => api.delete(`/incentives/${id}`),
  approve: (id, data) => api.post(`/incentives/${id}/approve`, data),
  reject: (id, data) => api.post(`/incentives/${id}/reject`, data),
  approveAll: (ids) => api.post('/incentives/approve-all', { ids }),
}

export const payrollExtrasApi = {
  bonus: (params) => api.get('/payroll/bonus', { params }),
  applyBonus: (data) => api.post('/payroll/bonus/apply', data),
  arrears: (params) => api.get('/payroll/arrears', { params }),
  applyArrears: (data) => api.post('/payroll/arrears/apply', data),
}

export const taxApi = {
  mine: (params) => api.get('/me/tax-declaration', { params }),
  preview: (data) => api.post('/me/tax-declaration/preview', data),
  save: (data) => api.put('/me/tax-declaration', data),
  list: (params) => api.get('/tax-declarations', { params }),
  review: (id, data) => api.post(`/tax-declarations/${id}/review`, data),
  reopen: (id) => api.post(`/tax-declarations/${id}/reopen`),
}

/** Browser download of a blob response. */
export function saveBlob(data, filename, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

export async function openPayslipPdf(id, { download } = {}) {
  const res = await payrollApi.fetchPayslipPdf(id)
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }))
  if (download) {
    const a = document.createElement('a')
    a.href = url
    a.download = `payslip-${id}.pdf`
    a.click()
  } else {
    window.open(url, '_blank', 'noopener')
  }
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}
