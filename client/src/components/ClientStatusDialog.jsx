import { useEffect, useRef, useState } from 'react'
import { CLIENT_STATUSES } from '../../../shared/clientOptions.js'
import { request } from '../lib/api.js'
import styles from './ClientStatusDialog.module.css'

// For a client with status client this is "Stop client", offering Stopped and Fraud. For a Stopped
// or Fraud client it is "Edit status", offering all three. The parent mounts this only while it is open.
export default function ClientStatusDialog({ client, onClose, onSaved }) {
  const dialogRef = useRef(null)
  const stopping = client.status === 'client'
  const options = stopping ? CLIENT_STATUSES.filter(option => option.value !== 'client') : CLIENT_STATUSES
  const [status, setStatus] = useState(stopping ? 'stopped' : client.status)
  // Kept while Client is selected, so switching back does not lose it.
  const [reason, setReason] = useState(client.status_reason ?? '')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const needsReason = status !== 'client'

  // No close() in a cleanup: StrictMode runs effects twice, and the close event
  // from the first cleanup would call onClose and shut the dialog at once.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setPending(true)
    try {
      const saved = await request(`/api/clients/${client.id}/status`, {
        method: 'PUT',
        body: { status, reason: needsReason ? reason : null },
      })
      onSaved(saved)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="client-status-title" onClose={onClose}>
      <h2 id="client-status-title" className={styles.title}>{stopping ? 'Stop client' : 'Edit status'}</h2>
      <p className={styles.subtitle}>{client.username} ({client.streamer})</p>
      <form onSubmit={handleSubmit} autoComplete="off">
        <fieldset className={styles.options}>
          <legend>Status</legend>
          {options.map(option => (
            <label key={option.value} className={styles.option}>
              <input
                type="radio"
                name="status"
                value={option.value}
                checked={status === option.value}
                onChange={() => setStatus(option.value)}
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        {needsReason && (
          <div className={styles.field}>
            <label className={styles.label} htmlFor="client-status-reason">Reason *</label>
            <textarea
              id="client-status-reason"
              className={`${styles.input} ${styles.textarea}`}
              rows={4}
              maxLength={500}
              required
              value={reason}
              onChange={e => setReason(e.target.value)}
            />
            <span className={styles.counter}>{reason.length}/500</span>
          </div>
        )}
        {!needsReason && (
          <p className={styles.hint}>The saved reason will be deleted.</p>
        )}
        <div className={styles.actions}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          <button className={styles.primary} type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
