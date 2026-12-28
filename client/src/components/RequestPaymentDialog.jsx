import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CLIENT_FEE_CURRENCIES, PAYMENT_TYPES } from '../../../shared/clientOptions.js'
import { useAuth } from '../hooks/useAuth.jsx'
import { request } from '../lib/api.js'
import { paymentMethodSummary } from '../lib/paymentFields.js'
import ClientSelect from './ClientSelect.jsx'
import styles from './GenerateInvoiceDialog.module.css'

// Generates an invoice asking a client to pay Talents. The parent mounts this only while it is open.
export default function RequestPaymentDialog({ onClose, onCreated }) {
  const { user } = useAuth()
  const dialogRef = useRef(null)
  // { clients, methods }, or null until loaded.
  const [data, setData] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [clientId, setClientId] = useState(null)
  // The chosen payment type, or null.
  const [type, setType] = useState(null)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  // No close() in a cleanup: see NewDealDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    let ignore = false
    setData(null)
    setLoadError('')
    Promise.all([
      request('/api/clients'),
      request('/api/invoices/talents-payment-methods'),
    ])
      .then(([clients, methods]) => {
        if (ignore) return
        setData({
          clients: [...clients].sort((a, b) => a.username.localeCompare(b.username)),
          methods,
        })
      })
      .catch(err => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [attempt])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setPending(true)
    try {
      await request('/api/our-invoices/clients', {
        method: 'POST',
        body: { client_id: clientId, payment_type: type, amount: Number(amount) },
      })
      // The ref is empty once the dialog is cancelled, which must not move the user.
      if (dialogRef.current) onCreated()
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  function closeButton(label) {
    return <button className={styles.button} type="button" onClick={onClose}>{label}</button>
  }

  function typeFields() {
    return (
      <fieldset className={styles.options}>
        <legend>Type *</legend>
        {PAYMENT_TYPES.map(option => {
          const method = data.methods.find(item => item.type === option.value)
          return (
            <label key={option.value} className={styles.option}>
              <input
                type="radio"
                name="payment_type"
                value={option.value}
                checked={type === option.value}
                onChange={() => setType(option.value)}
                disabled={!method.complete}
              />
              <span className={styles.optionText}>
                <span className={styles.optionType}>{option.label}</span>
                <span>
                  {method.complete ? paymentMethodSummary(method) : 'Payment details not filled in'}
                </span>
              </span>
            </label>
          )
        })}
      </fieldset>
    )
  }

  function renderContent() {
    if (loadError) {
      return (
        <>
          <div className={styles.failure}>
            <p className={styles.error} role="alert">{loadError}</p>
            <button className={styles.button} type="button" onClick={() => setAttempt(count => count + 1)}>
              Try again
            </button>
          </div>
          <div className={styles.actions}>{closeButton('Cancel')}</div>
        </>
      )
    }
    if (!data) {
      return (
        <>
          <p className={styles.muted}>Loading…</p>
          <div className={styles.actions}>{closeButton('Cancel')}</div>
        </>
      )
    }
    if (data.clients.length === 0) {
      return (
        <>
          <p className={styles.muted}>Add a client first.</p>
          <div className={styles.actions}>
            <Link className={styles.link} to="/app/clients">Go to Clients</Link>
            {closeButton('Close')}
          </div>
        </>
      )
    }
    return (
      <form onSubmit={handleSubmit} autoComplete="off">
        {/* The summary class is what spaces the fields apart. */}
        <div className={styles.summary}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="request-payment-client">Client *</label>
            <ClientSelect
              id="request-payment-client"
              clients={data.clients}
              value={clientId}
              onChange={setClientId}
            />
          </div>
          {typeFields()}
          {data.methods.some(method => !method.complete) && (
            <p className={styles.muted}>
              {user.role === 'admin' ? (
                <Link className={styles.link} to="/app/configurations/payment-details">
                  Add them in Payment Details
                </Link>
              ) : (
                'Ask an admin to add them.'
              )}
            </p>
          )}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="request-payment-amount">
              {type ? `Amount (${CLIENT_FEE_CURRENCIES[type]}) *` : 'Amount *'}
            </label>
            <input
              id="request-payment-amount"
              className={styles.input}
              type="number"
              min={0.01}
              max={1000000000}
              step={0.01}
              value={amount}
              onChange={e => setAmount(e.target.value)}
              required
            />
          </div>
        </div>
        <div className={styles.actions}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {closeButton('Cancel')}
          <button
            className={styles.primary}
            type="submit"
            disabled={pending || clientId === null || type === null}
          >
            {pending ? 'Generating…' : 'Generate Invoice'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="request-payment-title"
      onClose={onClose}
    >
      <h2 id="request-payment-title" className={styles.title}>Request Payment from Client</h2>
      <p className={styles.subtitle}>The client pays Talents.</p>
      {renderContent()}
    </dialog>
  )
}
