import { useEffect, useRef, useState } from 'react'
import { request } from '../lib/api.js'
import { statusPath } from '../lib/invoices.js'
import styles from './ConfirmDeleteDialog.module.css'

// The parent mounts this only while it is open.
export default function MoveInvoiceDialog({ invoice, to, title, confirmLabel, children, onClose, onMoved }) {
  const dialogRef = useRef(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  // No close() in a cleanup: see ClientFormDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  async function handleMove() {
    setError('')
    setPending(true)
    try {
      await request(statusPath(invoice), { method: 'PUT', body: { from: invoice.status, to } })
      onMoved()
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="move-invoice-title" onClose={onClose}>
      <h2 id="move-invoice-title" className={styles.title}>{title}</h2>
      <p className={styles.text}>{children}</p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {/* Cancel comes first so that it, not the confirm button, receives focus. */}
      <div className={styles.actions}>
        <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
        <button className={styles.primary} type="button" onClick={handleMove} disabled={pending}>
          {pending ? 'Moving…' : confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
