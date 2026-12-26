import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import InvitePasswordDialog from '../components/InvitePasswordDialog.jsx'
import { useAuth } from '../hooks/useAuth.jsx'
import { request } from '../lib/api.js'
import styles from './AuthPage.module.css'

export default function InvitePage() {
  const { user, loading, logout } = useAuth()
  const [email, setEmail] = useState('')
  const [invited, setInvited] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    document.title = 'Talents Hub — Accept your invite'
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    // Read now, not on mount: opening another invite in this tab changes only the hash.
    const token = window.location.hash.slice(1)
    if (!token) {
      setError('This invite link is incomplete. Copy the whole link and try again.')
      return
    }
    setPending(true)
    try {
      const { name } = await request('/api/auth/invite', { method: 'POST', body: { token, email } })
      setInvited({ name, token })
    } catch (err) {
      setError(err.message)
    }
    setPending(false)
  }

  async function handleSignOut() {
    setError('')
    try {
      await logout()
    } catch (err) {
      setError(err.message)
    }
  }

  if (loading) return null
  // The password was just saved.
  if (user && invited) return <Navigate to="/app" replace />

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Talents Hub</h1>
        {user ? (
          // Already signed in: setting a password here would replace that session.
          <>
            <p className={styles.subtitle}>
              You are signed in as {user.email}. Sign out to use this invite link.
            </p>
            <div className={styles.form}>
              {error && <p className={styles.error} role="alert">{error}</p>}
              <button className={styles.button} type="button" onClick={handleSignOut}>Sign out</button>
            </div>
            <Link className={styles.link} to="/app">Go to the app</Link>
          </>
        ) : (
          <>
            <p className={styles.subtitle}>Enter the email address you were invited with.</p>
            <form className={styles.form} onSubmit={handleSubmit}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="email">Email</label>
                <input
                  id="email"
                  className={styles.input}
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  autoFocus
                />
              </div>
              {error && <p className={styles.error} role="alert">{error}</p>}
              <button className={styles.button} type="submit" disabled={pending}>
                {pending ? 'Checking…' : 'Continue'}
              </button>
            </form>
          </>
        )}
      </div>
      {invited && <InvitePasswordDialog name={invited.name} token={invited.token} onClose={() => setInvited(null)} />}
    </main>
  )
}
