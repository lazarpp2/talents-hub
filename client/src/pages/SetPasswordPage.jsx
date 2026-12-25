import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.jsx'
import styles from './AuthPage.module.css'

export default function SetPasswordPage() {
  const { user, loading, setPassword } = useAuth()
  const navigate = useNavigate()
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  useEffect(() => {
    document.title = 'Talents Hub — Set your password'
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (newPassword !== confirmation) {
      setError('Passwords do not match')
      return
    }
    setPending(true)
    try {
      await setPassword(newPassword)
      navigate('/app', { replace: true })
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  if (loading) return null
  if (user) return <Navigate to="/app" replace />

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Set your password</h1>
        <p className={styles.subtitle}>Choose the password you will use from now on.</p>
        <form className={styles.form} onSubmit={handleSubmit}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="new-password">New password</label>
            <input
              id="new-password"
              className={styles.input}
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={e => setNewPassword(e.target.value)}
              required
              minLength={10}
              autoFocus
            />
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="confirm-password">Confirm password</label>
            <input
              id="confirm-password"
              className={styles.input}
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={e => setConfirmation(e.target.value)}
              required
              minLength={10}
            />
          </div>
          <p className={styles.help}>At least 10 characters.</p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save password'}
          </button>
        </form>
        <Link className={styles.link} to="/login">Back to sign in</Link>
      </div>
    </main>
  )
}
