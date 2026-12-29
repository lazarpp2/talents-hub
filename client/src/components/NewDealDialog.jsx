import { Fragment, useEffect, useRef, useState } from 'react'
import { FaEye, FaEyeSlash } from 'react-icons/fa6'
import { Link } from 'react-router-dom'
import { PAYMENT_RECIPIENTS, PAYMENT_TYPES, REVENUE_RECIPIENTS, labelFor } from '../../../shared/clientOptions.js'
import { request } from '../lib/api.js'
import { paymentMethodSummary } from '../lib/paymentFields.js'
import PaymentMethodPickerDialog from './PaymentMethodPickerDialog.jsx'
import styles from './NewDealDialog.module.css'

const EMPTY_FORM = {
  brand_id: '',
  cpa: '',
  rs_percent: '',
  fix_fee: '',
  streams_committed: '',
  description: '',
  base_url: '',
  api_token: '',
  payment_recipient: '',
  revenue_recipient: '',
}

const STEPS = ['Deal Terms', 'API Setup', 'Payments']

// The API takes numbers, with null for one left empty.
const toNumber = value => (value === '' ? null : Number(value))

// A double click on Next puts its second click on the button of the following step, which
// would skip a step or create the deal unseen. Next and Create both ignore that click.
function ignoreRepeatClick(e) {
  if (e.detail > 1) e.preventDefault()
}

// Creates a deal for the client in three steps. The parent mounts this only while it is open.
export default function NewDealDialog({ client, onClose, onCreated }) {
  const dialogRef = useRef(null)
  // null until the brands are loaded.
  const [brands, setBrands] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [step, setStep] = useState(1)
  const [form, setForm] = useState(EMPTY_FORM)
  const [showToken, setShowToken] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  // How the streamer is paid, or null. Kept while Talents is selected.
  const [paymentMethod, setPaymentMethod] = useState(null)
  const [picking, setPicking] = useState(false)

  // No close() in a cleanup: StrictMode runs effects twice, and the close event
  // from the first cleanup would call onClose and shut the dialog at once.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    let ignore = false
    setLoadError('')
    request('/api/brands')
      .then(list => {
        if (!ignore) setBrands([...list].sort((a, b) => a.brand.localeCompare(b.brand)))
      })
      .catch(err => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [attempt])

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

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
    if (form.payment_recipient === 'streamer' && paymentMethod === null) {
      setPicking(true)
      return
    }
    setError('')
    setPending(true)
    try {
      await request('/api/deals', {
        method: 'POST',
        body: {
          client_id: client.id,
          brand_id: Number(form.brand_id),
          cpa: toNumber(form.cpa),
          rs_percent: toNumber(form.rs_percent),
          fix_fee: toNumber(form.fix_fee),
          streams_committed: toNumber(form.streams_committed),
          description: form.description,
          base_url: form.base_url,
          api_token: form.api_token,
          payment_recipient: form.payment_recipient,
          payment_method_id: form.payment_recipient === 'streamer' ? paymentMethod.id : null,
          revenue_recipient: form.revenue_recipient,
        },
      })
      // The ref is empty once the dialog is cancelled, which must not move the user.
      if (dialogRef.current) onCreated()
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  function inputField(key, label, props) {
    return (
      <div className={styles.field}>
        <label className={styles.label} htmlFor={`deal-${key}`}>{label}</label>
        <input
          id={`deal-${key}`}
          className={styles.input}
          value={form[key]}
          onChange={e => set(key, e.target.value)}
          {...props}
        />
      </div>
    )
  }

  function numberField(key, label, max, step) {
    return inputField(key, label, { type: 'number', min: 0, max, step })
  }

  function tokenField() {
    const toggleLabel = showToken ? 'Hide API token' : 'Show API token'
    return (
      <div className={styles.field}>
        <label className={styles.label} htmlFor="deal-api_token">API Token</label>
        <div className={styles.tokenRow}>
          <input
            id="deal-api_token"
            className={styles.input}
            type={showToken ? 'text' : 'password'}
            value={form.api_token}
            onChange={e => set('api_token', e.target.value)}
            autoComplete="new-password"
            spellCheck={false}
            maxLength={2000}
          />
          <button
            className={styles.iconButton}
            type="button"
            onClick={() => setShowToken(shown => !shown)}
            aria-label={toggleLabel}
            title={toggleLabel}
          >
            {showToken ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
          </button>
        </div>
      </div>
    )
  }

  function termsFields() {
    return (
      <>
        <div className={styles.field}>
          <label className={styles.label} htmlFor="deal-brand_id">Brand *</label>
          <select
            id="deal-brand_id"
            className={styles.input}
            value={form.brand_id}
            onChange={e => chooseBrand(e.target.value)}
            required
            autoFocus
          >
            <option value="" disabled>Select…</option>
            {brands.map(brand => (
              <option key={brand.id} value={brand.id}>{brand.brand}</option>
            ))}
          </select>
        </div>
        {numberField('cpa', 'CPA', 1000000000, 0.01)}
        {numberField('rs_percent', 'RS%', 100, 1)}
        {numberField('fix_fee', 'Fix Fee', 1000000000, 0.01)}
        {numberField('streams_committed', 'Streams Committed', 1000000, 1)}
        <div className={`${styles.field} ${styles.wide}`}>
          <label className={styles.label} htmlFor="deal-description">KPI / Description</label>
          <textarea
            id="deal-description"
            className={`${styles.input} ${styles.textarea}`}
            rows={3}
            maxLength={255}
            value={form.description}
            onChange={e => set('description', e.target.value)}
          />
          <span className={styles.counter}>{form.description.length}/255</span>
        </div>
        <fieldset className={`${styles.recipients} ${styles.wide}`}>
          <legend className={styles.label}>Who takes the revenue from the brand? *</legend>
          {REVENUE_RECIPIENTS.map(option => (
            <label key={option.value} className={styles.recipient}>
              <input
                type="radio"
                name="revenue_recipient"
                value={option.value}
                checked={form.revenue_recipient === option.value}
                onChange={() => set('revenue_recipient', option.value)}
                required
              />
              {option.label}
            </label>
          ))}
        </fieldset>
      </>
    )
  }

  function apiFields() {
    return (
      <>
        {/* type="text", not "url": the browser would reject links typed without https://. */}
        {inputField('base_url', 'Base URL', {
          type: 'text',
          inputMode: 'url',
          maxLength: 500,
          autoFocus: true,
        })}
        {tokenField()}
      </>
    )
  }

  // The deal starts with its brand's Base URL. Another brand replaces it, even if edited:
  // the old link belongs to the old brand.
  function chooseBrand(id) {
    const { base_url } = brands.find(brand => String(brand.id) === id)
    setForm(current => ({ ...current, brand_id: id, base_url }))
  }

  function chooseRecipient(value) {
    set('payment_recipient', value)
    if (value === 'streamer') setPicking(true)
  }

  // A server error about the previous method, such as a deleted one, no longer applies.
  function choosePaymentMethod(method) {
    setPaymentMethod(method)
    setError('')
  }

  function paymentMethodRow() {
    return (
      <div className={`${styles.paymentMethod} ${styles.wide}`}>
        {paymentMethod ? (
          <div className={styles.field}>
            <span className={styles.label}>Payment method</span>
            <span className={styles.methodSummary}>
              {labelFor(PAYMENT_TYPES, paymentMethod.type)} · {paymentMethodSummary(paymentMethod)}
            </span>
          </div>
        ) : (
          <p className={styles.loading}>No payment method chosen.</p>
        )}
        <button className={styles.button} type="button" onClick={() => setPicking(true)}>
          {paymentMethod ? 'Change' : 'Choose payment method'}
        </button>
      </div>
    )
  }

  function paymentFields() {
    return (
      <>
        <fieldset className={`${styles.recipients} ${styles.wide}`}>
          <legend className={styles.label}>Who receives the payment? *</legend>
          {PAYMENT_RECIPIENTS.map((option, index) => (
            <label key={option.value} className={styles.recipient}>
              <input
                type="radio"
                name="payment_recipient"
                value={option.value}
                checked={form.payment_recipient === option.value}
                onChange={() => chooseRecipient(option.value)}
                required
                autoFocus={index === 0}
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        {form.payment_recipient === 'streamer' && paymentMethodRow()}
      </>
    )
  }

  function stepFields() {
    if (step === 1) return termsFields()
    if (step === 2) return apiFields()
    return paymentFields()
  }

  function renderContent() {
    if (brands === null) {
      return (
        <div className={styles.actions}>
          {loadError ? (
            <>
              <p className={styles.error} role="alert">{loadError}</p>
              <button className={styles.button} type="button" onClick={() => setAttempt(count => count + 1)}>
                Try again
              </button>
            </>
          ) : (
            <p className={styles.loading}>Loading brands…</p>
          )}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
        </div>
      )
    }
    if (brands.length === 0) {
      return (
        <div className={styles.actions}>
          <p className={styles.loading}>Add a brand first.</p>
          <Link className={styles.link} to="/app/brands">Go to Brands</Link>
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
        </div>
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
        <form className={styles.form} onSubmit={handleSubmit} autoComplete="off">
          {/* Keyed so each step mounts its own fields and autoFocus applies. */}
          <Fragment key={step}>{stepFields()}</Fragment>
          <div className={`${styles.actions} ${styles.wide}`}>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
            {step > 1 && (
              <button className={styles.button} type="button" onClick={back} disabled={pending}>
                Back
              </button>
            )}
            {step < STEPS.length ? (
              <button key="next" className={styles.primary} type="submit" onClick={ignoreRepeatClick}>
                Next
              </button>
            ) : (
              <button
                key="create"
                className={styles.primary}
                type="submit"
                disabled={pending}
                onClick={ignoreRepeatClick}
              >
                {pending ? 'Creating…' : 'Create deal'}
              </button>
            )}
          </div>
        </form>
      </>
    )
  }

  // The picker is next to this dialog, not inside it: React passes its close event on to parents.
  return (
    <>
      <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="new-deal-title" onClose={onClose}>
        <h2 id="new-deal-title" className={styles.title}>New Deal</h2>
        <p className={styles.subtitle}>{client.username} ({client.streamer})</p>
        {renderContent()}
      </dialog>
      {picking && (
        <PaymentMethodPickerDialog
          client={client}
          selected={paymentMethod}
          onClose={() => setPicking(false)}
          onChoose={choosePaymentMethod}
        />
      )}
    </>
  )
}
