import axios from 'axios'

const baseURL = import.meta.env.VITE_API_BASE_URL || ''
const TOKEN_KEY = 'avenza_access_token'

export const getStoredToken = () => localStorage.getItem(TOKEN_KEY)
export const setStoredToken = (token) => {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

export const api = axios.create({
  baseURL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = getStoredToken()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

let onUnauthorizedCallback = null
export const registerUnauthorizedHandler = (cb) => {
  onUnauthorizedCallback = cb
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status
    const detail = error?.response?.data?.detail
    if (Array.isArray(detail)) {
      error.response.data.detail = detail
        .map((issue) => {
          if (typeof issue?.msg !== 'string') return ''
          const field = Array.isArray(issue.loc) ? issue.loc.slice(1).join('.') : ''
          return field ? `${field}: ${issue.msg}` : issue.msg
        })
        .filter(Boolean)
        .join('; ') || 'Invalid request.'
    }
    const url = error?.config?.url || ''
    if (status === 401 && !url.includes('/api/auth/login') && !url.includes('/api/auth/register')) {
      setStoredToken(null)
      onUnauthorizedCallback?.()
    }
    return Promise.reject(error)
  }
)

// Auth endpoints
export const loginUser = (payload) =>
  api.post('/api/auth/login', payload).then((r) => r.data)
export const registerUser = (payload) =>
  api.post('/api/auth/register', payload).then((r) => r.data)
export const fetchRegistrationFacilities = () =>
  api.get('/api/auth/facilities').then((r) => r.data)
export const fetchCurrentUser = () =>
  api.get('/api/auth/me').then((r) => r.data)
export const fetchUsers = () => api.get('/api/auth/users').then((r) => r.data)
export const adminCreateUser = (payload) =>
  api.post('/api/auth/users', payload).then((r) => r.data)
export const approveUserRegistration = (userId) =>
  api.post(`/api/auth/users/${userId}/approve`).then((r) => r.data)
export const rejectUserRegistration = (userId) =>
  api.post(`/api/auth/users/${userId}/reject`).then((r) => r.data)
export const updateUserAccount = (userId, payload) =>
  api.patch(`/api/auth/users/${userId}`, payload).then((r) => r.data)

// Core AVENZA intelligence & management endpoints
export const fetchDashboard = () => api.get('/api/dashboard').then((r) => r.data)
export const fetchFacilities = () => api.get('/api/facilities').then((r) => r.data)
export const fetchFacilityDetail = (id) =>
  api.get(`/api/facilities/${id}`).then((r) => r.data)
export const createFacility = (payload) =>
  api.post('/api/facilities', payload).then((r) => r.data)
export const updateFacility = (id, payload) =>
  api.patch(`/api/facilities/${id}`, payload).then((r) => r.data)
export const fetchMedicines = () => api.get('/api/medicines').then((r) => r.data)
export const createMedicine = (payload) =>
  api.post('/api/medicines', payload).then((r) => r.data)
export const updateMedicine = (id, payload) =>
  api.patch(`/api/medicines/${id}`, payload).then((r) => r.data)
export const fetchInventory = (params) =>
  api.get('/api/inventory', { params }).then((r) => r.data)
export const addInventoryBatch = (payload) =>
  api.post('/api/inventory/batches', payload).then((r) => r.data)
export const updateInventoryBatch = (id, payload) =>
  api.patch(`/api/inventory/batches/${id}`, payload).then((r) => r.data)
export const logConsumption = (payload) =>
  api.post('/api/inventory/consumption', payload).then((r) => r.data)
export const fetchConsumptionHistory = (facility_id, medicine_id) =>
  api
    .get('/api/consumption', { params: { facility_id, medicine_id } })
    .then((r) => r.data)
export const fetchStockouts = (params, signal) =>
  api.get('/api/intelligence/stockouts', { params, signal }).then((r) => r.data)
export const fetchExpiry = (params) =>
  api.get('/api/intelligence/expiry', { params }).then((r) => r.data)
export const fetchRedistribution = () =>
  api.get('/api/redistribution/recommendations').then((r) => r.data)
export const approveTransfer = (payload) =>
  api.post('/api/redistribution/approve', payload).then((r) => r.data)
export const rejectTransfer = (payload) =>
  api.post('/api/redistribution/reject', payload).then((r) => r.data)
export const fetchProcurement = () =>
  api.get('/api/procurement/recommendations').then((r) => r.data)
export const createPurchaseOrder = (payload) =>
  api.post('/api/procurement/orders', payload).then((r) => r.data)
export const updatePurchaseOrderStatus = (poId, status) =>
  api.patch(`/api/procurement/orders/${poId}`, { status }).then((r) => r.data)
export const fetchSuppliers = () =>
  api.get('/api/procurement/suppliers').then((r) => r.data)
export const createSupplier = (payload) =>
  api.post('/api/procurement/suppliers', payload).then((r) => r.data)
export const updateSupplier = (id, payload) =>
  api.patch(`/api/procurement/suppliers/${id}`, payload).then((r) => r.data)
export const fetchSimulationState = () =>
  api.get('/api/simulation/state').then((r) => r.data)
export const fetchSimulationStatus = () =>
  api.get('/api/simulation/status').then((r) => r.data)
export const runSimulation = (payload) =>
  api.post('/api/simulation/run', payload).then((r) => r.data)
export const resetSimulation = () =>
  api.post('/api/simulation/reset').then((r) => r.data)
export const resetDemoDataset = () =>
  api.post('/api/system/reset-demo').then((r) => r.data)
