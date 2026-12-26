import { useEffect, useRef, useState } from 'react'
import { request } from '../lib/api.js'
import styles from './AffPlatformFormDialog.module.css'

// The parent mounts this only while it is open. onCreated is called even if the dialog
// was cancelled meanwhile: the server has saved the platform.
export default function AffPlatformFormDialog({ onClose, onCreated }) {
  const dialogRef = useRef(null)
  const [name, setName] = useState('')
  const [apiDocsUrl, setApiDocsUrl] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  // No close() in a cleanup: see ClientFormDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setPending(true)
    try {
      onCreated(await request('/api/aff-platforms', { method: 'POST', body: { name, api_docs_url: apiDocsUrl } }))
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="aff-platform-form-title" onClose={onClose}>
      <h2 id="aff-platform-form-title" className={styles.title}>Add Aff Platform</h2>
      <form className={styles.form} onSubmit={handleSubmit} autoComplete="off">
        <div className={styles.field}>
          <label className={styles.label} htmlFor="aff-platform-name">Name *</label>
          <input
            id="aff-platform-name"
            className={styles.input}
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            required
            maxLength={100}
            autoFocus
          />
        </div>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="aff-platform-docs">API Documentation *</label>
          <input
            id="aff-platform-docs"
            className={styles.input}
            type="text"
            inputMode="url"
            value={apiDocsUrl}
            onChange={e => setApiDocsUrl(e.target.value)}
            required
            maxLength={500}
            placeholder="https://"
          />
        </div>
        <div className={styles.actions}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          <button className={styles.primary} type="submit" disabled={pending}>
            {pending ? 'Adding…' : 'Add Aff Platform'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
