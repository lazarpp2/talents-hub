import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog.jsx'
import InvoicesTable from '../components/InvoicesTable.jsx'
import MoveInvoiceDialog from '../components/MoveInvoiceDialog.jsx'
import { formatMoney, loadInvoices } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTabPage.module.css'

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState(null)
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState(null)
  const [sending, setSending] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setInvoices(await loadInvoices(false, 'generated'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Invoices'
    load()
  }, [load])

  // Closes only its own dialog: a request can finish after that dialog was
  // cancelled and another one opened.
  function handleDeleted(id) {
    setInvoices(current => current.filter(invoice => invoice.id !== id))
    setDeleting(current => (current?.id === id ? null : current))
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
          No invoices to send. Generate one from <Link className={styles.link} to="/app/invoicing/fix-fees">Fix Fees</Link> or{' '}
          <Link className={styles.link} to="/app/invoicing/for-invoices">For Invoices</Link>.
        </p>
      )
    }
    return <InvoicesTable invoices={invoices} onDelete={setDeleting} onSend={setSending} />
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
          key={deleting.id}
          title="Delete invoice"
          path={`/api/invoices/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => handleDeleted(deleting.id)}
        >
          Delete {deleting.number} for {deleting.streamer}{deleting.brand !== null && ` and ${deleting.brand}`}?{' '}
          {deleting.source === 'fix_fee' &&
            `${formatMoney(deleting.amount, deleting.currency)} goes back to the deal's balance in Fix Fees. `}
          {deleting.source === 'month_closure' &&
            `${formatMoney(deleting.amount, deleting.currency)} goes back to the ${formatMonth(deleting.month)} balance in For Invoices. `}
          This cannot be undone.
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
