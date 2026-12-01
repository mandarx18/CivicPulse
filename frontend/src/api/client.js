const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api').replace(/\/$/, '')

/**
 * Sends an authenticated API request using Clerk's per-request getToken().
 * Never caches or persists tokens manually in localStorage.
 */
export async function apiRequest(path, { method = 'GET', body, getToken, headers = {} } = {}) {
  const requestHeaders = { ...headers }

  if (typeof getToken === 'function') {
    const token = await getToken()
    if (token) {
      requestHeaders.Authorization = `Bearer ${token}`
    }
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData
  if (body && !isFormData && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json'
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: requestHeaders,
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
  })

  const payload = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof payload?.error === 'string' ? payload.error : payload?.error?.message || `Request failed (${response.status})`
    const error = new Error(message)
    error.status = response.status
    error.code = payload?.error?.code || 'REQUEST_FAILED'
    throw error
  }

  return payload
}
