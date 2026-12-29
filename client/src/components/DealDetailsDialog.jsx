import { useEffect, useRef, useState } from 'react'
import { FaEye, FaEyeSlash } from 'react-icons/fa6'
import { PAYMENT_RECIPIENTS, PAYMENT_TYPES, REVENUE_RECIPIENTS, labelFor } from '../../../shared/clientOptions.js'
import { request } from '../lib/api.js'
import { BANK_FIELDS, CRYPTO_FIELDS } from '../lib/paymentFields.js'
import CountryFlag from './CountryFlag.jsx'
import PaymentMethodFormDialog from './PaymentMethodFormDialog.jsx'
import PaymentMethodPickerDialog from './PaymentMethodPickerDialog.jsx'
import styles from './DealDetailsDialog.module.css'

const FORM_KEYS = [
  'client_id',
  'brand_id',
  'cpa',
  'rs_percent',
  'fix_fee',
  'streams_committed',
  'description',
  'base_url',
  'api_token',
  'payment_recipient',
  'revenue_recipient',
]

// The saved deal as form values: the inputs need strings, not null.
const toForm = deal => Object.fromEntries(FORM_KEYS.map(key => [key, String(deal[key] ?? '')]))

// The API takes numbers, with null for one left empty.
const toNumber = value => (value === '' ? null : Number(value))

// Read-only text, a dash for null.
function Item({ label, className, children }) {
  return (
    <div className={className ? `${styles.item} ${className}` : styles.item}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{children ?? <span className={styles.muted}>—</span>}</span>
    </div>
  )
}

// Shows the whole deal in a form and saves it. The parent mounts this only while it is open.
export default function DealDetailsDialog({ deal, onClose, onSaved }) {
  const dialogRef = useRef(null)
  // These are null until loaded. The list item has no API token, so a form built from it would
  // erase the saved one.
  const [details, setDetails] = useState(null)
  const [clients, setClients] = useState(null)
  const [brands, setBrands] = useState(null)
  const [form, setForm] = useState(null)
  // How the streamer is paid, or null. Kept while Talents is selected.
  const [paymentMethod, setPaymentMethod] = useState(null)
  const [picking, setPicking] = useState(false)
  // The open edit form as { method }, or null.
  const [editing, setEditing] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [showToken, setShowToken] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const dealId = deal.id
  const client = clients?.find(item => String(item.id) === form?.client_id)

  // No close() in a cleanup: StrictMode runs effects twice, and the close event
  // from the first cleanup would call onClose and shut the dialog at once.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    let ignore = false
    setLoadError('')
    Promise.all([
      request(`/api/deals/${dealId}`),
      request('/api/clients'),
      request('/api/brands'),
    ])
      .then(([data, clientList, brandList]) => {
        if (ignore) return
        setClients([...clientList].sort((a, b) => a.username.localeCompare(b.username)))
        setBrands([...brandList].sort((a, b) => a.brand.localeCompare(b.brand)))
        setDetails(data)
        setForm(toForm(data))
        setPaymentMethod(data.payment_method)
      })
      .catch(err => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [dealId, attempt])

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

  // A payment method belongs to one client.
  function chooseClient(id) {
    set('client_id', id)
    setPaymentMethod(null)
  }

  // The Reports page sends the token to the Base URL, so one brand's token must not be kept
  // for another brand's address. The saved brand gets its saved link and token back.
  function chooseBrand(id) {
    const source = Number(id) === details.brand_id
      ? details
      : { base_url: brands.find(brand => String(brand.id) === id).base_url, api_token: '' }
    setForm(current => ({
      ...current,
      brand_id: id,
      base_url: source.base_url ?? '',
      api_token: source.api_token ?? '',
    }))
  }

  function chooseRecipient(value) {
    set('payment_recipient', value)
    if (value === 'streamer' && paymentMethod === null) setPicking(true)
  }

  // A server error about the previous method, such as a deleted one, no longer applies.
  function choosePaymentMethod(method) {
    setPaymentMethod(method)
    setError('')
  }

  // Closes only its own form: a request can finish after that form was cancelled and another
  // one opened, or after another method was chosen.
  function handleMethodSaved(saved, opened) {
    setPaymentMethod(current => (current?.id === saved.id ? saved : current))
    setEditing(current => (current === opened ? null : current))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (form.payment_recipient === 'streamer' && paymentMethod === null) {
      setPicking(true)
      return
    }
    setError('')
    setPending(true)
    try {
      const saved = await request(`/api/deals/${dealId}`, {
        method: 'PUT',
        body: {
          client_id: Number(form.client_id),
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
      onSaved(saved)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  function inputField(key, label, props) {
    return (
      <div className={styles.field}>
        <label className={styles.label} htmlFor={`deal-details-${key}`}>{label}</label>
        <input
          id={`deal-details-${key}`}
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
        <label className={styles.label} htmlFor="deal-details-api_token">API Token</label>
        <div className={styles.tokenRow}>
          <input
            id="deal-details-api_token"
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

  function termsSection() {
    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Deal Terms</h3>
        <div className={styles.list}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="deal-details-client_id">Client *</label>
            <select
              id="deal-details-client_id"
              className={styles.input}
              value={form.client_id}
              onChange={e => chooseClient(e.target.value)}
              required
              autoFocus
            >
              {clients.map(item => (
                <option key={item.id} value={item.id}>{item.username} ({item.streamer})</option>
              ))}
            </select>
          </div>
          <Item label="Streamer">{client.streamer}</Item>
          <Item label="Streamer Main GEO"><CountryFlag code={client.main_geo} /></Item>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="deal-details-brand_id">Brand *</label>
            <select
              id="deal-details-brand_id"
              className={styles.input}
              value={form.brand_id}
              onChange={e => chooseBrand(e.target.value)}
              required
            >
              {brands.map(brand => (
                <option key={brand.id} value={brand.id}>{brand.brand}</option>
              ))}
            </select>
          </div>
          {numberField('cpa', 'CPA', 1000000000, 0.01)}
          {numberField('rs_percent', 'RS%', 100, 1)}
          {numberField('fix_fee', 'Fix Fee', 1000000000, 0.01)}
          {numberField('streams_committed', 'Committed Streams', 1000000, 1)}
          <div className={`${styles.field} ${styles.wide}`}>
            <label className={styles.label} htmlFor="deal-details-description">KPI / Description</label>
            <textarea
              id="deal-details-description"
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
          <p className={`${styles.hint} ${styles.wide}`}>
            A change applies to months closed from now on.
          </p>
        </div>
      </section>
    )
  }

  function apiSection() {
    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>API Setup</h3>
        <div className={styles.list}>
          {/* type="text", not "url": the browser would reject links typed without https://. */}
          {inputField('base_url', 'Base URL', { type: 'text', inputMode: 'url', maxLength: 500 })}
          {tokenField()}
          {Number(form.brand_id) !== details.brand_id && (
            <p className={`${styles.hint} ${styles.wide}`}>
              Changing the brand filled in its Base URL and cleared the API Token.
            </p>
          )}
        </div>
      </section>
    )
  }

  function paymentMethodDetails() {
    const fields = paymentMethod?.type === 'crypto' ? CRYPTO_FIELDS : BANK_FIELDS
    return (
      <>
        {paymentMethod ? (
          <>
            <Item label="Payment Method">{labelFor(PAYMENT_TYPES, paymentMethod.type)}</Item>
            {fields.map(field => (
              <Item
                key={field.name}
                label={field.label}
                className={field.multiline ? `${styles.wide} ${styles.preWrap}` : undefined}
              >
                {paymentMethod[field.name]}
              </Item>
            ))}
          </>
        ) : (
          <p className={`${styles.hint} ${styles.wide}`}>No payment method chosen.</p>
        )}
        <div className={`${styles.methodButtons} ${styles.wide}`}>
          <button className={styles.button} type="button" onClick={() => setPicking(true)}>
            {paymentMethod ? 'Change' : 'Choose payment method'}
          </button>
          {paymentMethod && (
            <button
              className={styles.button}
              type="button"
              onClick={() => setEditing({ method: paymentMethod })}
            >
              Edit
            </button>
          )}
        </div>
        {paymentMethod && (
          <p className={`${styles.hint} ${styles.wide}`}>
            Edit changes this client&apos;s saved payment method right away, on every deal that uses it.
          </p>
        )}
      </>
    )
  }

  function paymentSection() {
    return (
      <section className={styles.section}>
        <h3 className={styles.sectionTitle}>Payments</h3>
        <div className={styles.list}>
          <fieldset className={`${styles.recipients} ${styles.wide}`}>
            <legend className={styles.label}>Who receives the payment? *</legend>
            {PAYMENT_RECIPIENTS.map(option => (
              <label key={option.value} className={styles.recipient}>
                <input
                  type="radio"
                  name="payment_recipient"
                  value={option.value}
                  checked={form.payment_recipient === option.value}
                  onChange={() => chooseRecipient(option.value)}
                  required
                />
                {option.label}
              </label>
            ))}
          </fieldset>
          {form.payment_recipient === 'streamer' && paymentMethodDetails()}
        </div>
      </section>
    )
  }

  function renderContent() {
    if (form === null) {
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
            <p className={styles.loading}>Loading…</p>
          )}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
        </div>
      )
    }
    return (
      <form onSubmit={handleSubmit} autoComplete="off">
        {termsSection()}
        {apiSection()}
        {paymentSection()}
        <div className={styles.actions}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          <button className={styles.primary} type="submit" disabled={pending}>
            {pending ? 'Saving…' : 'Save changes'}
          </button>
        </div>
      </form>
    )
  }

  // The payment dialogs are next to this one, not inside it: React passes their close event on
  // to parents.
  return (
    <>
      <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="deal-details-title" onClose={onClose}>
        <h2 id="deal-details-title" className={styles.title}>Deal details</h2>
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
      {editing && (
        <PaymentMethodFormDialog
          clientId={client.id}
          type={editing.method.type}
          method={editing.method}
          onClose={() => setEditing(null)}
          onSaved={saved => handleMethodSaved(saved, editing)}
        />
      )}
    </>
  )
}
