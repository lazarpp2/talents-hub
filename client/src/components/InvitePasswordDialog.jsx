import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../hooks/useAuth.jsx'
import styles from './InvitePasswordDialog.module.css'

// The parent mounts this only while it is open. It does not navigate: InvitePage
// does, once user is set.
export default function InvitePasswordDialog({ name, token, onClose }) {
  const { setPassword } = useAuth()
  const dialogRef = useRef(null)
  const [newPassword, setNewPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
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
    if (newPassword !== confirmation) {
      setError('Passwords do not match')
      return
    }
    setPending(true)
    try {
      await setPassword(newPassword, token)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="invite-password-title"
      // Chrome closes on a second Escape whatever onCancel does, so reopen mid-save.
      onClose={() => (pending ? dialogRef.current.showModal() : onClose())}
      // Escape must not close it mid-save: the page would then not know the password was set here.
      onCancel={e => pending && e.preventDefault()}
    >
      <h2 id="invite-password-title" className={styles.title}>Set your password</h2>
      <p className={styles.text}>Welcome, {name}. Choose the password you will use from now on.</p>
      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="invite-new-password">New password</label>
          <input
            id="invite-new-password"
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
          <label className={styles.label} htmlFor="invite-confirm-password">Confirm password</label>
          <input
            id="invite-confirm-password"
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
        <div className={styles.actions}>
          <button className={styles.button} type="button" onClick={onClose} disabled={pending}>Cancel</button>
          <button className={styles.primary} type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save password'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
