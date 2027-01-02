import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import MoveInvoiceDialog from '../components/MoveInvoiceDialog.jsx'
import TalentsInvoicesTable from '../components/TalentsInvoicesTable.jsx'
import { request } from '../lib/api.js'
import { formatMoney } from '../lib/invoices.js'
import styles from './InvoicingTabPage.module.css'

const HEADINGS = { requested: 'Requested', paid: 'Paid' }

// The confirmation for each move, by where it goes. 'balance' deletes the invoice.
const MOVES = {
  paid: {
    title: 'Mark as paid',
    confirmLabel: 'Paid',
    text: invoice => `Mark ${invoice.number} for ${invoice.brand} as paid? It moves to Paid. This cannot be undone.`,
  },
  balance: {
    title: 'Return to Balance',
    confirmLabel: 'Return to Balance',
    text: invoice =>
      `Return ${formatMoney(invoice.amount, invoice.currency)} to the balance of ${invoice.brand}? Invoice ${invoice.number} is deleted. This cannot be undone.`,
  },
}

// One status tab of Talents $$$: Talents' own 10% invoices.
export default function TalentsInvoicesPage({ status }) {
  const [invoices, setInvoices] = useState(null)
  const [error, setError] = useState('')
  // null or { invoice, to }.
  const [moving, setMoving] = useState(null)

  const heading = HEADINGS[status]

  const load = useCallback(async () => {
    setError('')
    try {
      const all = await request('/api/talents/invoices')
      setInvoices(all.filter(invoice => invoice.status === status))
    } catch (err) {
      setError(err.message)
    }
  }, [status])

  useEffect(() => {
    document.title = `Talents Hub — Talents $$$, ${heading}`
    load()
  }, [heading, load])

  // Closes only its own dialog: a request can finish after that dialog was
  // cancelled and another one opened.
  function handleMoved({ invoice, to }) {
    setInvoices(current => current.filter(item => item.id !== invoice.id))
    setMoving(current => (current?.invoice.id === invoice.id && current.to === to ? null : current))
  }

  function renderEmpty() {
    return status === 'requested' ? (
      <p className={styles.muted}>
        No requested invoices. Generate one in <Link className={styles.link} to="/app/talents/balance-brands">Balance (Brand)</Link>.
      </p>
    ) : (
      <p className={styles.muted}>
        No paid invoices. Mark one as paid from <Link className={styles.link} to="/app/talents/requested">Requested</Link>.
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
      <TalentsInvoicesTable
        invoices={invoices}
        backTo={`/app/talents/${status}`}
        backLabel={heading}
        onPaid={status === 'requested' ? move('paid') : undefined}
        onReturn={status === 'requested' ? move('balance') : undefined}
      />
    )
  }

  const dialog = moving && MOVES[moving.to]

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
          {dialog.text(moving.invoice)}
        </MoveInvoiceDialog>
      )}
    </div>
  )
}
