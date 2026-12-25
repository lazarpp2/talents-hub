export const SESSION_EXPIRED = 'session-expired'

const GENERIC_ERROR = 'Something went wrong. Please try again.'

// Every endpoint answers { data, error }. Returns data, or throws a message
// that can be shown to the user.
export async function request(path, { method = 'GET', body } = {}) {
  let payload
  let status
  try {
    const res = await fetch(path, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    status = res.status
    payload = await res.json()
  } catch {
    throw new Error(GENERIC_ERROR)
  }
  // Outside /api/auth a 401 means the session ended; AuthProvider then signs out.
  if (status === 401 && !path.startsWith('/api/auth/')) {
    window.dispatchEvent(new Event(SESSION_EXPIRED))
  }
  if (payload.error) throw new Error(payload.error)
  return payload.data
}
