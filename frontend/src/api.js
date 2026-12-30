export async function authRequest(action, body) { return apiRequest('/api/auth/' + action, body ? 'POST' : 'GET', body) }
export async function apiRequest(path, method = 'GET', body, signal) {
  let response
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    })
  } catch {
    throw new Error('Unable to reach ClientFlow. Please try again.')
  }

  if (response.status === 204) return
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const error = new Error(data?.message || 'Unable to complete the request. Please try again.')
    error.status = response.status
    error.code = data?.code
    error.retryAfter = Number(response.headers.get('Retry-After'))
    throw error
  }
  if (response.headers.has('X-Session-TTL-Ms')) {
    data.expiresAt = Date.now() + Number(response.headers.get('X-Session-TTL-Ms'))
  }
  return data
}

export async function checkHealth() {
  const response = await fetch('/api/health', {
    signal: AbortSignal.timeout(12000),
  })

  const data = await response.json()
  // Express still reports its own status when a Firestore check returns 503.
  if (data.backend !== 'ok') throw new Error('Unexpected health response')
  return data
}
