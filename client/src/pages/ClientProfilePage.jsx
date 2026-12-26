import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useParams } from 'react-router-dom'
import { request } from '../lib/api.js'
import styles from './ClientProfilePage.module.css'

function tabClass({ isActive }) {
  return isActive ? `${styles.tab} ${styles.active}` : styles.tab
}

export default function ClientProfilePage() {
  const { id } = useParams()
  // null until loaded.
  const [client, setClient] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let ignore = false
    setClient(null)
    setError('')
    request(`/api/clients/${encodeURIComponent(id)}`)
      .then(data => {
        if (!ignore) setClient(data)
      })
      .catch(err => {
        if (!ignore) setError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [id, attempt])

  useEffect(() => {
    document.title = `Talents Hub — ${client ? client.username : 'Client'}`
  }, [client])

  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={() => setAttempt(count => count + 1)}>
            Try again
          </button>
        </div>
      )
    }
    if (!client) return <p className={styles.muted}>Loading client…</p>
    return (
      <>
        <div className={styles.heading}>
          <h1 className={styles.title}>{client.username}</h1>
          <p className={styles.muted}>{client.streamer}</p>
        </div>
        <nav className={styles.tabs} aria-label="Client profile">
          <NavLink to={`/app/clients/${client.id}/details`} className={tabClass}>Details</NavLink>
          <NavLink to={`/app/clients/${client.id}/payment-details`} className={tabClass}>Payment Details</NavLink>
        </nav>
        <Outlet context={{ client, onClientSaved: setClient }} />
      </>
    )
  }

  return (
    <div className={styles.page}>
      <Link className={styles.back} to="/app/clients">← Clients</Link>
      {renderContent()}
    </div>
  )
}
