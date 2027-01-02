import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog.jsx'
import MoveInvoiceDialog from '../components/MoveInvoiceDialog.jsx'
import PaymentsTable from '../components/PaymentsTable.jsx'
import { request } from '../lib/api.js'
import { formatMoney } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTabPage.module.css'

const HEADINGS = { generated: 'Invoices', sent: 'Sent', received: 'Received' }

// The confirmation for each move, by the statuses it moves from and to.
const MOVES = {
  'generated-sent': {
    title: 'Mark as sent',
    confirmLabel: 'Sent',
    text: name => `Mark ${name} as sent? It moves from Invoices to Sent.`,
  },
  'sent-received': {
    title: 'Mark as received',
    confirmLabel: 'Received',
    text: name => `Mark ${name} as received? It moves from Sent to Received.`,
  },
  'sent-generated': {
    title: 'Return to Invoices',
    confirmLabel: 'Return to Invoices',
    text: name => `Return ${name} to Invoices? It will no longer be marked as sent.`,
  },
  'received-sent': {
    title: 'Return to Sent',
    confirmLabel: 'Return to Sent',
    text: name => `Return ${name} to Sent? It will no longer be marked as received.`,
  },
}

// Where a deleted invoice's amount goes.
function returnsTo(invoice) {
  const section = invoice.kind === 'fix_fee' ? 'Fix Fees' : 'Revenue'
  if (invoice.grouped) return `the brand's total in ${section}, Accumulated Deals`
  if (invoice.kind === 'fix_fee') return "the deal's balance in Fix Fees"
  return `the ${formatMonth(invoice.month)} balance in Revenue`
}

// One status tab of Payments: the invoices of the new Revenue and Fix Fees sections.
export default function PaymentsPage({ status }) {
  const [invoices, setInvoices] = useState(null)
  const [error, setError] = useState('')
  // null or { invoice, to }.
  const [moving, setMoving] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const heading = HEADINGS[status]

  const load = useCallback(async () => {
    setError('')
    try {
      const all = await request('/api/deal-invoices')
      setInvoices(all.filter(invoice => invoice.status === status))
    } catch (err) {
      setError(err.message)
    }
  }, [status])

  useEffect(() => {
    document.title = `Talents Hub — Payments, ${heading}`
    load()
  }, [heading, load])

  const remove = id => setInvoices(current => current.filter(invoice => invoice.id !== id))

  // Both close only their own dialog: a request can finish after that dialog was
  // cancelled and another one opened.
  function handleMoved({ invoice, to }) {
    remove(invoice.id)
    setMoving(current => (current?.invoice.id === invoice.id && current.to === to ? null : current))
  }

  function handleDeleted(id) {
    remove(id)
    setDeleting(current => (current?.id === id ? null : current))
  }

  function renderEmpty() {
    if (status === 'generated') {
      return (
        <p className={styles.muted}>
          No invoices to send. Generate one in <Link className={styles.link} to="/app/revenue">Revenue</Link> or{' '}
          <Link className={styles.link} to="/app/fix-fees">Fix Fees</Link>.
        </p>
      )
    }
    return status === 'sent' ? (
      <p className={styles.muted}>
        No sent invoices. Mark one as sent from <Link className={styles.link} to="/app/payments/invoices">Invoices</Link>.
      </p>
    ) : (
      <p className={styles.muted}>
        No received invoices. Mark one as received from <Link className={styles.link} to="/app/payments/sent">Sent</Link>.
      </p>
    )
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
    if (invoices.length === 0) return renderEmpty()
    const move = to => invoice => setMoving({ invoice, to })
    return (
      <PaymentsTable
        invoices={invoices}
        backTo={`/app/payments/${status === 'generated' ? 'invoices' : status}`}
        backLabel={heading}
        onSend={status === 'generated' ? move('sent') : undefined}
        onReceive={status === 'sent' ? move('received') : undefined}
        onEdit={status === 'generated' ? undefined : move(status === 'sent' ? 'generated' : 'sent')}
        onDelete={status === 'received' ? undefined : setDeleting}
      />
    )
  }

  const dialog = moving && MOVES[`${moving.invoice.status}-${moving.to}`]

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>{heading}</h2>
          {invoices && (
            <p className={styles.muted}>{invoices.length} {invoices.length === 1 ? 'invoice' : 'invoices'}</p>
          )}
        </div>
      </div>
      {renderContent()}
      {moving && (
        <MoveInvoiceDialog
          key={`${moving.invoice.id}-${moving.to}`}
          invoice={moving.invoice}
          to={moving.to}
          title={dialog.title}
          confirmLabel={dialog.confirmLabel}
          onClose={() => setMoving(null)}
          onMoved={() => handleMoved(moving)}
        >
          {dialog.text(`${moving.invoice.number} for ${moving.invoice.brand}`)}
        </MoveInvoiceDialog>
      )}
      {deleting && (
        <ConfirmDeleteDialog
          key={deleting.id}
          title="Delete invoice"
          path={`/api/deal-invoices/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => handleDeleted(deleting.id)}
        >
          Delete {deleting.number} for {deleting.brand}? {formatMoney(deleting.amount, deleting.currency)} goes
          back to {returnsTo(deleting)}. This cannot be undone.
        </ConfirmDeleteDialog>
      )}
    </div>
  )
}
