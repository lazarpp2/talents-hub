import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { useAuth } from '../hooks/useAuth.jsx'
import { request } from '../lib/api.js'
import { formatMoney } from '../lib/invoices.js'
import { paymentMethodSummary } from '../lib/paymentFields.js'
import { formatMonth } from '../lib/periods.js'
import PaymentMethodFormDialog from './PaymentMethodFormDialog.jsx'
import styles from './GenerateInvoiceDialog.module.css'

// Generates Talents' own invoice for one revenue row, billed to the brand. The parent mounts this
// only while it is open. The amount is the server's, so only the payment method is chosen.
export default function GenerateOurInvoiceDialog({ item, onClose, onSaved }) {
  const { user } = useAuth()
  const dialogRef = useRef(null)
  // Talents' methods of both types, complete or not, or null until loaded.
  const [methods, setMethods] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  // The chosen type, or null.
  const [selected, setSelected] = useState(null)
  // The open add form as { type, method }, or null.
  const [adding, setAdding] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const blocked = item.missing_brand_fields.length > 0
  const choices = methods?.filter(method => method.complete)
  const chosen = choices?.find(method => method.type === selected)

  // No close() in a cleanup: see NewDealDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    if (blocked) return undefined
    let ignore = false
    setMethods(null)
    setLoadError('')
    request('/api/invoices/talents-payment-methods')
      .then(list => {
        if (!ignore) setMethods(list)
      })
      .catch(err => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [blocked, attempt])

  // Closes only its own form: a save can finish after that form was cancelled and another opened.
  function handleSaved(saved, opened) {
    setAdding(current => (current === opened ? null : current))
    const added = { ...saved, type: opened.type, complete: true }
    setMethods(current => current && current.map(method => (method.type === added.type ? added : method)))
    setSelected(added.type)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setPending(true)
    try {
      await request('/api/our-invoices', {
        method: 'POST',
        body: { source: item.source, source_id: item.source_id, payment_type: chosen.type },
      })
      // The invoice exists, so the list behind is out of date even if the dialog was cancelled.
      onSaved()
      // The ref is empty once the dialog is cancelled.
      if (dialogRef.current) onClose()
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  function addButtons() {
    if (user.role !== 'admin') return null
    const incomplete = methods.filter(method => !method.complete)
    if (incomplete.length === 0) return null
    return (
      <div className={styles.addButtons}>
        {incomplete.map(method => (
          <button
            key={method.type}
            className={styles.button}
            type="button"
            onClick={() => setAdding({ type: method.type, method })}
          >
            Add {labelFor(PAYMENT_TYPES, method.type)}
          </button>
        ))}
      </div>
    )
  }

  function methodFields() {
    if (loadError) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{loadError}</p>
          <button className={styles.button} type="button" onClick={() => setAttempt(count => count + 1)}>
            Try again
          </button>
        </div>
      )
    }
    if (!methods) return <p className={styles.muted}>Loading payment methods…</p>
    return (
      <>
        {choices.length === 0 ? (
          user.role !== 'admin' && (
            <p className={styles.muted}>No Talents payment details yet. Ask an admin to add them.</p>
          )
        ) : (
          <fieldset className={styles.options}>
            <legend>Payment method *</legend>
            {choices.map(method => (
              <label key={method.type} className={styles.option}>
                <input
                  type="radio"
                  name="payment_method"
                  value={method.type}
                  checked={selected === method.type}
                  onChange={() => setSelected(method.type)}
                  required
                />
                <span className={styles.optionText}>
                  <span className={styles.optionType}>{labelFor(PAYMENT_TYPES, method.type)}</span>
                  <span>{paymentMethodSummary(method)}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {addButtons()}
      </>
    )
  }

  function renderContent() {
    if (blocked) {
      return (
        <>
          <p className={styles.muted}>
            Add these to {item.brand} first: {item.missing_brand_fields.join(', ')}.
          </p>
          <div className={styles.actions}>
            <Link className={styles.link} to="/app/brands">Go to Brands</Link>
            <button className={styles.button} type="button" onClick={onClose}>Close</button>
          </div>
        </>
      )
    }
    return (
      <form onSubmit={handleSubmit} autoComplete="off">
        <dl className={styles.summary}>
          <div className={styles.field}>
            <dt className={styles.label}>Type</dt>
            <dd>{item.source === 'fix_fee' ? 'Fix Fee' : 'Revenue'}</dd>
          </div>
          <div className={styles.field}>
            <dt className={styles.label}>Amount</dt>
            <dd>{formatMoney(item.amount, item.currency)}</dd>
          </div>
        </dl>
        {methodFields()}
        <div className={styles.actions}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          <button className={styles.primary} type="submit" disabled={pending || !chosen}>
            {pending ? 'Generating…' : 'Generate invoice'}
          </button>
        </div>
      </form>
    )
  }

  // The add form is next to this dialog, not inside it: React passes its close event on to parents.
  return (
    <>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="generate-our-invoice-title"
        onClose={onClose}
      >
        <h2 id="generate-our-invoice-title" className={styles.title}>Generate Invoice</h2>
        <p className={styles.subtitle}>
          {item.streamer} · {item.brand} · {formatMonth(item.month)}
        </p>
        {renderContent()}
      </dialog>
      {adding && (
        <PaymentMethodFormDialog
          business
          type={adding.type}
          method={adding.method}
          onClose={() => setAdding(null)}
          onSaved={saved => handleSaved(saved, adding)}
        />
      )}
    </>
  )
}
