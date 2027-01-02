import { Fragment, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PAYMENT_RECIPIENTS, PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { useAuth } from '../hooks/useAuth.jsx'
import { request } from '../lib/api.js'
import { formatMoney } from '../lib/invoices.js'
import { paymentMethodSummary } from '../lib/paymentFields.js'
import PaymentMethodFormDialog from './PaymentMethodFormDialog.jsx'
import styles from './GenerateInvoiceDialog.module.css'

const STEPS = ['Receiver', 'Payment Details', 'Generate Invoice']

// Streamer first here.
const RECEIVERS = [...PAYMENT_RECIPIENTS].reverse()

// A client's method has an id; each of Talents' own has only its type.
const methodKey = method => method.id ?? method.type

// A double click on Next puts its second click on the button of the following step, which
// would skip a step or create the invoice unseen. Next and Generate both ignore that click.
function ignoreRepeatClick(e) {
  if (e.detail > 1) e.preventDefault()
}

// Generates a proforma invoice in three steps. The parent mounts this only while it is open.
// item is the row being invoiced: a fix fee or a closed month. The invoice is posted to path, with
// the reference fields saying what is invoiced. subtitle is the text under the title. receivers,
// if given, lists the PAYMENT_RECIPIENTS values that may be chosen.
export default function GenerateInvoiceDialog({
  item,
  path,
  reference,
  subtitle,
  receivers,
  onClose,
  onSaved,
  onCreated,
}) {
  const { user } = useAuth()
  const dialogRef = useRef(null)
  const [step, setStep] = useState(1)
  const [receiver, setReceiver] = useState(item.payment_recipient ?? '')
  // The receiver now, for a save that finishes after it has changed.
  const receiverRef = useRef(receiver)
  // The receiver's methods, or null until loaded. For Talents both types, complete or not.
  const [methods, setMethods] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [selected, setSelected] = useState(null)
  // The open add form as { type, receiver, method }, or null.
  const [adding, setAdding] = useState(null)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const forStreamer = receiver === 'streamer'
  // What can be chosen: of Talents' own details, only the complete ones.
  const choices = forStreamer ? methods : methods?.filter(method => method.complete)
  const chosen = choices?.find(method => methodKey(method) === selected)

  // No close() in a cleanup: see NewDealDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    if (step !== 2) return undefined
    let ignore = false
    setMethods(null)
    setLoadError('')
    request(
      receiver === 'streamer'
        ? `/api/clients/${item.client_id}/payment-methods`
        : '/api/invoices/talents-payment-methods',
    )
      .then(list => {
        if (ignore) return
        setMethods(list)
        const dealMethod = item.payment_method_id
        if (receiver === 'streamer' && list.some(method => method.id === dealMethod)) {
          setSelected(current => current ?? dealMethod)
        }
      })
      .catch(err => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [step, receiver, attempt, item.client_id, item.payment_method_id])

  function chooseReceiver(value) {
    if (value === receiver) return
    receiverRef.current = value
    setReceiver(value)
    setMethods(null)
    setSelected(null)
  }

  // Closes only its own form: a request can finish after that form was cancelled and another
  // one opened, or after the receiver was changed.
  function handleSaved(saved, opened) {
    setAdding(current => (current === opened ? null : current))
    if (opened.receiver !== receiverRef.current) return
    const added = opened.receiver === 'streamer'
      ? saved
      : { ...saved, type: opened.type, complete: true }
    setMethods(current => {
      if (!current) return current
      if (opened.receiver === 'streamer') return [added, ...current]
      return current.map(method => (method.type === added.type ? added : method))
    })
    setSelected(methodKey(added))
  }

  function back() {
    setError('')
    setStep(current => current - 1)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (step < STEPS.length) {
      setStep(current => current + 1)
      return
    }
    setError('')
    if (Number(amount) > item.balance) {
      setError('Invoice Amount cannot be more than the available amount')
      return
    }
    setPending(true)
    try {
      const invoice = await request(path, {
        method: 'POST',
        body: {
          ...reference,
          receiver,
          payment_method_id: forStreamer ? chosen.id : null,
          payment_type: forStreamer ? null : chosen.type,
          amount: Number(amount),
        },
      })
      // The invoice exists, so the list behind is out of date even if the dialog was cancelled.
      onSaved()
      // The ref is empty once the dialog is cancelled, which must not move the user.
      if (dialogRef.current) onCreated(invoice)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  function receiverFields() {
    return (
      <fieldset className={styles.options}>
        <legend>Receiver *</legend>
        {RECEIVERS.filter(option => !receivers || receivers.includes(option.value)).map((option, index) => (
          <label key={option.value} className={styles.option}>
            <input
              type="radio"
              name="receiver"
              value={option.value}
              checked={receiver === option.value}
              onChange={() => chooseReceiver(option.value)}
              required
              autoFocus={index === 0}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
    )
  }

  function addButton(type, method) {
    return (
      <button
        key={type}
        className={styles.button}
        type="button"
        onClick={() => setAdding({ type, receiver, method })}
      >
        Add {labelFor(PAYMENT_TYPES, type)}
      </button>
    )
  }

  function addButtons() {
    if (forStreamer) {
      return <div className={styles.addButtons}>{['crypto', 'bank'].map(type => addButton(type))}</div>
    }
    if (user.role !== 'admin') return null
    const incomplete = methods.filter(method => !method.complete)
    if (incomplete.length === 0) return null
    return (
      <div className={styles.addButtons}>
        {incomplete.map(method => addButton(method.type, method))}
      </div>
    )
  }

  function emptyMessage() {
    if (forStreamer) return 'No payment methods yet. Add one to continue.'
    if (user.role !== 'admin') return 'No Talents payment details yet. Ask an admin to add them.'
    return null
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
          emptyMessage() && <p className={styles.muted}>{emptyMessage()}</p>
        ) : (
          <fieldset className={styles.options}>
            <legend>Payment method *</legend>
            {choices.map(method => (
              <label key={methodKey(method)} className={styles.option}>
                <input
                  type="radio"
                  name="payment_method"
                  value={methodKey(method)}
                  checked={selected === methodKey(method)}
                  onChange={() => setSelected(methodKey(method))}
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

  function invoiceFields() {
    return (
      <>
        <dl className={styles.summary}>
          <div className={styles.field}>
            <dt className={styles.label}>Receiver</dt>
            <dd>{labelFor(PAYMENT_RECIPIENTS, receiver)}</dd>
          </div>
          <div className={styles.field}>
            <dt className={styles.label}>Payment method</dt>
            <dd>{labelFor(PAYMENT_TYPES, chosen.type)} · {paymentMethodSummary(chosen)}</dd>
          </div>
          <div className={styles.field}>
            <dt className={styles.label}>Available Amount</dt>
            <dd>{formatMoney(item.balance, item.currency)}</dd>
          </div>
        </dl>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="invoice-amount">Invoice Amount *</label>
          <input
            id="invoice-amount"
            className={styles.input}
            type="number"
            min={0.01}
            max={item.balance}
            step={0.01}
            value={amount}
            onChange={e => setAmount(e.target.value)}
            required
            autoFocus
          />
        </div>
      </>
    )
  }

  function stepFields() {
    if (step === 1) return receiverFields()
    if (step === 2) return methodFields()
    return invoiceFields()
  }

  function renderContent() {
    if (item.missing_brand_fields.length > 0) {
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
      <>
        <ol className={styles.steps}>
          {STEPS.map((name, index) => (
            <li
              key={name}
              className={step === index + 1 ? styles.currentStep : undefined}
              aria-current={step === index + 1 ? 'step' : undefined}
            >
              {index + 1}. {name}
            </li>
          ))}
        </ol>
        <form onSubmit={handleSubmit} autoComplete="off">
          {/* Keyed so each step mounts its own fields and autoFocus applies. */}
          <Fragment key={step}>{stepFields()}</Fragment>
          <div className={styles.actions}>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
            {step > 1 && (
              <button className={styles.button} type="button" onClick={back} disabled={pending}>
                Back
              </button>
            )}
            {step < STEPS.length ? (
              <button
                key="next"
                className={styles.primary}
                type="submit"
                disabled={step === 2 && !chosen}
                onClick={ignoreRepeatClick}
              >
                Next
              </button>
            ) : (
              <button
                key="generate"
                className={styles.primary}
                type="submit"
                disabled={pending}
                onClick={ignoreRepeatClick}
              >
                {pending ? 'Generating…' : 'Generate invoice'}
              </button>
            )}
          </div>
        </form>
      </>
    )
  }

  // The add form is next to this dialog, not inside it: React passes its close event on to parents.
  return (
    <>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="generate-invoice-title"
        onClose={onClose}
      >
        <h2 id="generate-invoice-title" className={styles.title}>Generate Invoice</h2>
        <p className={styles.subtitle}>{subtitle}</p>
        {renderContent()}
      </dialog>
      {adding && (
        <PaymentMethodFormDialog
          clientId={adding.receiver === 'streamer' ? item.client_id : undefined}
          type={adding.type}
          method={adding.method}
          business={adding.receiver === 'talents'}
          onClose={() => setAdding(null)}
          onSaved={saved => handleSaved(saved, adding)}
        />
      )}
    </>
  )
}
