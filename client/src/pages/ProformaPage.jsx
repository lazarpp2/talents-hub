import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { request } from '../lib/api.js'
import { formatDate, formatMoney } from '../lib/invoices.js'
import { BANK_FIELDS, CRYPTO_FIELDS } from '../lib/paymentFields.js'
import { formatMonth } from '../lib/periods.js'
import styles from './ProformaPage.module.css'

// Only a number is sent: other words under /api/invoices are different endpoints.
function loadInvoice(apiPath, id) {
  if (!/^\d+$/.test(id)) return Promise.reject(new Error('Invoice not found'))
  return request(`${apiPath}/${id}`)
}

// A line item's text. The document adds the streamer's name.
function describeAffInvoice(invoice) {
  if (invoice.source === 'fix_fee') return 'Fix Fee'
  if (invoice.source === 'month_closure') return `Services, ${formatMonth(invoice.month)}`
  return 'Services'
}

function ProformaDocument({ invoice, describe }) {
  const fields = invoice.payment_type === 'crypto' ? CRYPTO_FIELDS : BANK_FIELDS
  // An invoice without items is its own single line.
  const items = invoice.items ?? [invoice]
  const total = formatMoney(invoice.amount, invoice.currency)

  return (
    <article className={styles.document}>
      <header className={styles.header}>
        <h1 className={styles.title}>Proforma invoice</h1>
        <dl className={styles.meta}>
          <dt>Number</dt>
          <dd>{invoice.number}</dd>
          <dt>Date of issue</dt>
          <dd>{formatDate(invoice.created_at)}</dd>
        </dl>
      </header>

      <div className={styles.parties}>
        <section className={styles.party}>
          <h2 className={styles.label}>Bill to</h2>
          <p className={styles.name}>{invoice.company_name ?? invoice.streamer}</p>
          {invoice.company_address !== null && <p className={styles.address}>{invoice.company_address}</p>}
          {invoice.tax_id !== null && <p>Tax ID: {invoice.tax_id}</p>}
        </section>

        <section className={styles.party}>
          <h2 className={styles.label}>Pay to</h2>
          <p className={styles.name}>{invoice.receiver === 'streamer' ? invoice.streamer : 'Talents'}</p>
          <p>{labelFor(PAYMENT_TYPES, invoice.payment_type)}</p>
          <dl className={styles.payment}>
            {fields
              .filter(field => invoice.payment_details[field.name] !== null)
              .map(field => (
                <div key={field.name}>
                  <dt>{field.label}</dt>
                  <dd>{invoice.payment_details[field.name]}</dd>
                </div>
              ))}
          </dl>
        </section>
      </div>

      <table className={styles.items}>
        <thead>
          <tr>
            <th scope="col">Description</th>
            <th scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            // The list never changes, so the index is a stable key.
            <tr key={index}>
              <td>{describe(item)} — {item.streamer}</td>
              <td>{formatMoney(item.amount, invoice.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className={styles.total}>
        <span>Total due</span>
        <strong>{total}</strong>
      </p>
    </article>
  )
}

// Outside AppLayout, so that the sidebar is neither on screen nor in the printout.
// The defaults show an AFF invoice. A link's state can override the back link,
// so that it returns to the tab the invoice was opened from.
export default function ProformaPage({
  apiPath = '/api/invoices',
  backTo = '/app/invoicing/invoices',
  backLabel = 'Invoices',
  describe = describeAffInvoice,
}) {
  const { id } = useParams()
  const { state } = useLocation()
  // null until loaded.
  const [invoice, setInvoice] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let ignore = false
    setInvoice(null)
    setError('')
    loadInvoice(apiPath, id)
      .then(data => {
        if (!ignore) setInvoice(data)
      })
      .catch(err => {
        if (!ignore) setError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [apiPath, id, attempt])

  // Browsers suggest the title as the PDF file name.
  useEffect(() => {
    document.title = invoice ? `Proforma ${invoice.number}` : 'Talents Hub — Proforma'
  }, [invoice])

  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={() => setAttempt(count => count + 1)}>
            Try again
          </button>
        </div>
      )
    }
    if (!invoice) return <p className={styles.muted}>Loading invoice…</p>
    return <ProformaDocument invoice={invoice} describe={describe} />
  }

  return (
    <main className={styles.page}>
      <div className={styles.toolbar}>
        <Link className={styles.back} to={state?.backTo ?? backTo}>← {state?.backLabel ?? backLabel}</Link>
        <button className={styles.button} type="button" disabled={!invoice} onClick={() => window.print()}>
          Print / Save as PDF
        </button>
      </div>
      {renderContent()}
    </main>
  )
}
