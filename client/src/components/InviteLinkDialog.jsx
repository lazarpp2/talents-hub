import { useEffect, useRef, useState } from 'react'
import styles from './InviteLinkDialog.module.css'

// The parent mounts this only while it is open, keyed by token.
export default function InviteLinkDialog({ manager, token, onClose }) {
  const dialogRef = useRef(null)
  const inputRef = useRef(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  // The token goes after # so that it is never sent to the server in a URL
  // or written to access logs.
  const link = `${window.location.origin}/invite#${token}`

  // No close() in a cleanup: see ClientFormDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  async function handleCopy() {
    setError('')
    try {
      // Also throws when navigator.clipboard is unavailable.
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setCopied(false)
      inputRef.current?.focus()
      inputRef.current?.select()
      setError('Could not copy. Copy the link from the field.')
    }
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="invite-link-title" onClose={onClose}>
      <h2 id="invite-link-title" className={styles.title}>Invite link</h2>
      <p className={styles.text}>
        Send this link to {manager.name} ({manager.email}). They will need to enter this email address.
      </p>
      <div className={styles.field}>
        <label className={styles.label} htmlFor="invite-link">Invite link</label>
        <input
          ref={inputRef}
          id="invite-link"
          className={styles.input}
          type="text"
          value={link}
          readOnly
          onFocus={e => e.target.select()}
        />
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button className={styles.button} type="button" onClick={handleCopy}>
          {copied ? 'Copied' : 'Copy link'}
        </button>
        <button className={styles.primary} type="button" onClick={onClose}>Done</button>
      </div>
      <p className={styles.help}>
        The link works once and expires in 7 days. It is shown only now; you can create a new one later.
      </p>
    </dialog>
  )
}
