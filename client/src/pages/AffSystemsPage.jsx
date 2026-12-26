import { useCallback, useEffect, useRef, useState } from 'react'
import AffPlatformFormDialog from '../components/AffPlatformFormDialog.jsx'
import AffPlatformsTable from '../components/AffPlatformsTable.jsx'
import { request } from '../lib/api.js'
import styles from './AffSystemsPage.module.css'

export default function AffSystemsPage() {
  const [platforms, setPlatforms] = useState(null)
  const [error, setError] = useState('')
  // The number of the open Add dialog, or null. Each opening gets a new one.
  const [adding, setAdding] = useState(null)
  const addCount = useRef(0)

  const load = useCallback(async () => {
    setError('')
    try {
      setPlatforms(await request('/api/aff-platforms'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Aff Systems'
    load()
  }, [load])

  // Runs even if the form was cancelled meanwhile, as the server has saved the platform.
  // Closes only its own form: another one may have been opened since.
  function handleCreated(platform, dialog) {
    setPlatforms(current => [platform, ...current])
    setAdding(current => (current === dialog ? null : current))
  }

  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={load}>Try again</button>
        </div>
      )
    }
    if (!platforms) return <p className={styles.muted}>Loading Aff Platforms…</p>
    if (platforms.length === 0) return <p className={styles.muted}>No Aff Platforms yet.</p>
    return <AffPlatformsTable platforms={platforms} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Aff Systems</h2>
          {platforms && (
            <p className={styles.muted}>{platforms.length} {platforms.length === 1 ? 'platform' : 'platforms'}</p>
          )}
        </div>
        {platforms && (
          <button className={styles.addButton} type="button" onClick={() => setAdding(++addCount.current)}>
            Add Aff Platform
          </button>
        )}
      </div>
      {renderContent()}
      {adding && (
        <AffPlatformFormDialog
          key={adding}
          onClose={() => setAdding(null)}
          onCreated={created => handleCreated(created, adding)}
        />
      )}
    </div>
  )
}
