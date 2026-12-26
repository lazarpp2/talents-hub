import { useEffect, useRef, useState } from 'react'
import { request } from '../lib/api.js'
import styles from './ConfirmDeleteDialog.module.css'

// The parent mounts this only while it is open.
export default function ConfirmDeleteDialog({ client, onClose, onDeleted }) {
  const dialogRef = useRef(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  // No close() in a cleanup: see ClientFormDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  async function handleDelete() {
    setError('')
    setPending(true)
    try {
      await request(`/api/clients/${client.id}`, { method: 'DELETE' })
      onDeleted(client.id)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="delete-client-title" onClose={onClose}>
      <h2 id="delete-client-title" className={styles.title}>Delete client</h2>
      <p className={styles.text}>
        Delete {client.username} ({client.streamer})? This cannot be undone.
      </p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {/* Cancel comes first so that it, not Delete, receives focus. */}
      <div className={styles.actions}>
        <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
        <button className={styles.danger} type="button" onClick={handleDelete} disabled={pending}>
          {pending ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </dialog>
  )
}
