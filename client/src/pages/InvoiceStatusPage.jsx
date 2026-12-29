import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import InvoiceStatusTable from '../components/InvoiceStatusTable.jsx'
import MoveInvoiceDialog from '../components/MoveInvoiceDialog.jsx'
import { loadInvoices } from '../lib/invoices.js'
import styles from './InvoicingTabPage.module.css'

const HEADINGS = { sent: 'Sent', received: 'Received' }

// The confirmation for each move, by the status it moves to.
const MOVES = {
  received: {
    title: 'Mark as received',
    confirmLabel: 'Received',
    text: (number, name) => `Mark ${number} for ${name} as received? It moves from Sent to Received.`,
  },
  generated: {
    title: 'Return to Invoices',
    confirmLabel: 'Return to Invoices',
    text: (number, name) => `Return ${number} for ${name} to Invoices? It will no longer be marked as sent.`,
  },
  sent: {
    title: 'Return to Sent',
    confirmLabel: 'Return to Sent',
    text: (number, name) => `Return ${number} for ${name} to Sent? It will no longer be marked as received.`,
  },
}

// The Sent and Received tabs of AFF Invoicing and, with ours, of Our Invoices.
export default function InvoiceStatusPage({ ours = false, status }) {
  const [invoices, setInvoices] = useState(null)
  const [error, setError] = useState('')
  // null or { invoice, to }.
  const [moving, setMoving] = useState(null)

  const heading = HEADINGS[status]
  const section = ours ? '/app/our-invoices' : '/app/invoicing'

  const load = useCallback(async () => {
    setError('')
    try {
      setInvoices(await loadInvoices(ours, status))
    } catch (err) {
      setError(err.message)
    }
  }, [ours, status])

  useEffect(() => {
    document.title = `Talents Hub — ${ours ? 'Our ' : ''}${heading}`
    load()
  }, [ours, heading, load])

  // Closes only its own dialog: a request can finish after that dialog was
  // cancelled and another one opened.
  function handleMoved({ invoice, to }) {
    setInvoices(current => current.filter(item => item.number !== invoice.number))
    setMoving(current => (current?.invoice.number === invoice.number && current.to === to ? null : current))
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
      return status === 'sent' ? (
        <p className={styles.muted}>
          No sent invoices. Mark one as sent from <Link className={styles.link} to={`${section}/invoices`}>Invoices</Link>.
        </p>
      ) : (
        <p className={styles.muted}>
          No received invoices. Mark one as received from <Link className={styles.link} to={`${section}/sent`}>Sent</Link>.
        </p>
      )
    }
    return (
      <InvoiceStatusTable
        invoices={invoices}
        ours={ours}
        backTo={`${section}/${status}`}
        backLabel={heading}
        onReceive={status === 'sent' ? invoice => setMoving({ invoice, to: 'received' }) : undefined}
        onEdit={invoice => setMoving({ invoice, to: status === 'sent' ? 'generated' : 'sent' })}
      />
    )
  }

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
          key={`${moving.invoice.number}-${moving.to}`}
          invoice={moving.invoice}
          to={moving.to}
          title={MOVES[moving.to].title}
          confirmLabel={MOVES[moving.to].confirmLabel}
          onClose={() => setMoving(null)}
          onMoved={() => handleMoved(moving)}
        >
          {MOVES[moving.to].text(moving.invoice.number, moving.invoice.brand ?? moving.invoice.streamer)}
        </MoveInvoiceDialog>
      )}
    </div>
  )
}
