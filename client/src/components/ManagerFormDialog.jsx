import { useEffect, useRef, useState } from 'react'
import { request } from '../lib/api.js'
import styles from './ManagerFormDialog.module.css'

// The parent mounts this only while it is open. onCreated is called even if the dialog
// was cancelled meanwhile: the invite token in the response cannot be read again.
export default function ManagerFormDialog({ onClose, onCreated }) {
  const dialogRef = useRef(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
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
      onCreated(await request('/api/managers', { method: 'POST', body: { name, email } }))
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="manager-form-title" onClose={onClose}>
      <h2 id="manager-form-title" className={styles.title}>Add manager</h2>
      <form className={styles.form} onSubmit={handleSubmit} autoComplete="off">
        <div className={styles.field}>
          <label className={styles.label} htmlFor="manager-name">Name *</label>
          <input
            id="manager-name"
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
          <label className={styles.label} htmlFor="manager-email">Email *</label>
          <input
            id="manager-email"
            className={styles.input}
            type="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            maxLength={254}
          />
        </div>
        <div className={styles.actions}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          <button className={styles.primary} type="submit" disabled={pending}>
            {pending ? 'Adding…' : 'Add manager'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
