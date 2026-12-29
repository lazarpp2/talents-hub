import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog.jsx'
import OurInvoicesTable from '../components/OurInvoicesTable.jsx'
import { request } from '../lib/api.js'
import { formatMoney } from '../lib/invoices.js'
import styles from './InvoicingTabPage.module.css'

// Newest first. created_at sorts as text, and number is unique across both kinds.
function newestFirst(a, b) {
  return b.created_at.localeCompare(a.created_at) || b.number.localeCompare(a.number)
}

export default function OurInvoicesListPage() {
  const [invoices, setInvoices] = useState(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      const [own, proformas] = await Promise.all([request('/api/our-invoices'), request('/api/invoices')])
      const fixFees = proformas.filter(invoice => invoice.section === 'our')
      setInvoices([...own, ...fixFees].sort(newestFirst))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Our Invoices'
    load()
  }, [load])

  // By number: the two kinds can share an id. Closes only its own dialog: a
  // request can finish after that dialog was cancelled and another one opened.
  function handleDeleted(number) {
    setInvoices(current => current.filter(invoice => invoice.number !== number))
    setDeleting(current => (current?.number === number ? null : current))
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
    if (!invoices) return <p className={styles.muted}>Loading invoices…</p>
    if (invoices.length === 0) {
      return (
        <p className={styles.muted}>
          No invoices yet. Generate one from <Link className={styles.link} to="/app/our-invoices/revenue">Revenue</Link>,{' '}
          <Link className={styles.link} to="/app/our-invoices/fix-fees">Fix Fees</Link> or{' '}
          <Link className={styles.link} to="/app/our-invoices/accumulated">Accumulated Revenue</Link>.
        </p>
      )
    }
    return <OurInvoicesTable invoices={invoices} onDelete={setDeleting} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Invoices</h2>
          {invoices && (
            <p className={styles.muted}>{invoices.length} {invoices.length === 1 ? 'invoice' : 'invoices'}</p>
          )}
        </div>
      </div>
      {renderContent()}
      {deleting && (
        <ConfirmDeleteDialog
          key={deleting.number}
          title="Delete invoice"
          path={`/api/invoices/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => handleDeleted(deleting.number)}
        >
          Delete {deleting.number} for {deleting.streamer} and {deleting.brand}?{' '}
          {formatMoney(deleting.amount, deleting.currency)} goes back to the deal's balance in Fix Fees. This cannot be
          undone.
        </ConfirmDeleteDialog>
      )}
    </div>
  )
}
