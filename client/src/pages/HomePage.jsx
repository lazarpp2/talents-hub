import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth.jsx'
import styles from './HomePage.module.css'

export default function HomePage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  useEffect(() => {
    document.title = 'Talents Hub'
  }, [])

  async function handleSignOut() {
    setError('')
    try {
      await logout()
      navigate('/login')
    } catch (err) {
      // The session cookie is still set, so say so instead of looking signed out.
      setError(err.message)
    }
  }

  return (
    <main className={styles.page}>
      <div>
        <h1 className={styles.title}>Talents Hub</h1>
        <p className={styles.text}>Signed in as {user.email}</p>
        <button className={styles.button} type="button" onClick={handleSignOut}>Sign out</button>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
    </main>
  )
}
