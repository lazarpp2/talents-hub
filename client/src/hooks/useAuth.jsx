import { createContext, useContext, useEffect, useState } from 'react'

const GENERIC_ERROR = 'Something went wrong. Please try again.'

const AuthContext = createContext(null)

// Every endpoint answers { data, error }. Returns data, or throws a message
// that can be shown to the user.
async function request(path, { method = 'GET', body } = {}) {
  let payload
  try {
    const res = await fetch(path, {
      method,
      credentials: 'include',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    })
    payload = await res.json()
  } catch {
    throw new Error(GENERIC_ERROR)
  }
  if (payload.error) throw new Error(payload.error)
  return payload.data
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    request('/api/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  async function login(email, password) {
    const data = await request('/api/auth/login', { method: 'POST', body: { email, password } })
    if (!data.setup_required) setUser(data.user)
    return data
  }

  async function setPassword(password) {
    const data = await request('/api/auth/set-password', { method: 'POST', body: { password } })
    setUser(data)
    return data
  }

  async function logout() {
    await request('/api/auth/logout', { method: 'POST' })
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, setPassword, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
