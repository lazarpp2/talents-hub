import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog.jsx'
import DealDetailsDialog from '../components/DealDetailsDialog.jsx'
import DealsTable from '../components/DealsTable.jsx'
import { request } from '../lib/api.js'
import styles from './DealsPage.module.css'

export default function DealsPage() {
  const [deals, setDeals] = useState(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [viewing, setViewing] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setDeals(await request('/api/deals'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Deals'
    load()
  }, [load])

  // Both close only their own dialog: a request can finish after that dialog
  // was cancelled and another one opened.
  function handleSaved(saved) {
    setDeals(current => current.map(deal => (deal.id === saved.id ? saved : deal)))
    setViewing(current => (current?.id === saved.id ? null : current))
  }

  function handleDeleted(id) {
    setDeals(current => current.filter(deal => deal.id !== id))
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
    if (!deals) return <p className={styles.muted}>Loading deals…</p>
    if (deals.length === 0) {
      return (
        <p className={styles.muted}>
          No deals yet. Start one with New Deal on the <Link className={styles.link} to="/app/clients">Clients page</Link>.
        </p>
      )
    }
    return <DealsTable deals={deals} onView={setViewing} onDelete={setDeleting} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Deals</h1>
          {deals && (
            <p className={styles.muted}>{deals.length} {deals.length === 1 ? 'deal' : 'deals'}</p>
          )}
        </div>
      </div>
      {renderContent()}
      {viewing && (
        <DealDetailsDialog
          key={viewing.id}
          deal={viewing}
          onClose={() => setViewing(null)}
          onSaved={handleSaved}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          key={deleting.id}
          title="Delete deal"
          path={`/api/deals/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => handleDeleted(deleting.id)}
        >
          Delete the deal between {deleting.username} and {deleting.brand}? This cannot be undone.
        </ConfirmDeleteDialog>
      )}
    </div>
  )
}
