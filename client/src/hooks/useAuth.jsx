import { createContext, useContext, useEffect, useState } from 'react'
import { request, SESSION_EXPIRED } from '../lib/api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    request('/api/auth/me')
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    const signOut = () => setUser(null)
    window.addEventListener(SESSION_EXPIRED, signOut)
    return () => window.removeEventListener(SESSION_EXPIRED, signOut)
  }, [])

  async function login(email, password) {
    const data = await request('/api/auth/login', { method: 'POST', body: { email, password } })
    if (!data.setup_required) setUser(data.user)
    return data
  }

  // inviteToken is only for a manager accepting an invite.
  async function setPassword(password, inviteToken) {
    const data = await request('/api/auth/set-password', { method: 'POST', body: { password, invite_token: inviteToken } })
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
