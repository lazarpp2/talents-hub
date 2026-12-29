import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog.jsx'
import OurInvoicesTable from '../components/OurInvoicesTable.jsx'
import MoveInvoiceDialog from '../components/MoveInvoiceDialog.jsx'
import { formatMoney, loadInvoices } from '../lib/invoices.js'
import styles from './InvoicingTabPage.module.css'

export default function OurInvoicesListPage() {
  const [invoices, setInvoices] = useState(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [sending, setSending] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setInvoices(await loadInvoices(true, 'generated'))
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

  function handleMoved(number) {
    setInvoices(current => current.filter(invoice => invoice.number !== number))
    setSending(current => (current?.number === number ? null : current))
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
          No invoices to send. Generate one from <Link className={styles.link} to="/app/our-invoices/revenue">Revenue</Link>,{' '}
          <Link className={styles.link} to="/app/our-invoices/fix-fees">Fix Fees</Link> or{' '}
          <Link className={styles.link} to="/app/our-invoices/accumulated">Accumulated Revenue</Link>.
        </p>
      )
    }
    return <OurInvoicesTable invoices={invoices} onDelete={setDeleting} onSend={setSending} />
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
      {sending && (
        <MoveInvoiceDialog
          key={sending.number}
          invoice={sending}
          to="sent"
          title="Mark as sent"
          confirmLabel="Sent"
          onClose={() => setSending(null)}
          onMoved={() => handleMoved(sending.number)}
        >
          Mark {sending.number} for {sending.brand ?? sending.streamer} as sent? It moves from Invoices to Sent.
        </MoveInvoiceDialog>
      )}
    </div>
  )
}
