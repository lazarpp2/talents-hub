import { useCallback, useEffect, useRef, useState } from 'react'
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog.jsx'
import InviteLinkDialog from '../components/InviteLinkDialog.jsx'
import ManagerFormDialog from '../components/ManagerFormDialog.jsx'
import ManagersTable from '../components/ManagersTable.jsx'
import { request } from '../lib/api.js'
import styles from './ManagersPage.module.css'

export default function ManagersPage() {
  const [managers, setManagers] = useState(null)
  const [error, setError] = useState('')
  // The number of the open Add dialog, or null. Each opening gets a new one.
  const [adding, setAdding] = useState(null)
  const addCount = useRef(0)
  const [deleting, setDeleting] = useState(null)
  // { manager, token } while a link is shown. The token is kept nowhere else.
  const [invite, setInvite] = useState(null)
  const [renewingId, setRenewingId] = useState(null)
  const [renewError, setRenewError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setManagers(await request('/api/managers'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Managers'
    load()
  }, [load])

  // Runs even if the form was cancelled meanwhile, as the link cannot be shown again.
  // Closes only its own form: another one may have been opened since.
  function handleCreated({ manager, invite_token }, dialog) {
    setManagers(current => [manager, ...current])
    setAdding(current => (current === dialog ? null : current))
    setInvite({ manager, token: invite_token })
  }

  async function handleRenew({ id }) {
    if (renewingId !== null) return
    setRenewError('')
    setRenewingId(id)
    try {
      const { manager, invite_token } = await request(`/api/managers/${id}/invite`, { method: 'POST' })
      setManagers(current => current.map(item => (item.id === manager.id ? manager : item)))
      setInvite({ manager, token: invite_token })
    } catch (err) {
      setRenewError(err.message)
      // The row is out of date: the manager has since accepted or been removed.
      await load()
    }
    setRenewingId(null)
  }

  function handleDeleted(id) {
    setManagers(current => current.filter(manager => manager.id !== id))
    setDeleting(current => (current?.id === id ? null : current))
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
    if (!managers) return <p className={styles.muted}>Loading managers…</p>
    if (managers.length === 0) return <p className={styles.muted}>No managers yet.</p>
    return (
      <ManagersTable
        managers={managers}
        renewingId={renewingId}
        onRenew={handleRenew}
        onDelete={setDeleting}
      />
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Managers</h2>
          {managers && (
            <p className={styles.muted}>{managers.length} {managers.length === 1 ? 'manager' : 'managers'}</p>
          )}
        </div>
        {managers && (
          <button className={styles.addButton} type="button" onClick={() => setAdding(++addCount.current)}>
            Add manager
          </button>
        )}
      </div>
      {renewError && <p className={styles.error} role="alert">{renewError}</p>}
      {renderContent()}
      {adding && (
        <ManagerFormDialog
          key={adding}
          onClose={() => setAdding(null)}
          onCreated={created => handleCreated(created, adding)}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          key={deleting.id}
          title="Delete manager"
          path={`/api/managers/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => handleDeleted(deleting.id)}
        >
          Delete {deleting.name} ({deleting.email})? They will lose access at once. This cannot be undone.
        </ConfirmDeleteDialog>
      )}
      {/* Last, so that a link arriving while another dialog is open is not missed. */}
      {invite && (
        <InviteLinkDialog
          key={invite.token}
          manager={invite.manager}
          token={invite.token}
          onClose={() => setInvite(null)}
        />
      )}
    </div>
  )
}
