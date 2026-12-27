import { useEffect, useRef, useState } from 'react'
import { FaEye, FaEyeSlash } from 'react-icons/fa6'
import { BRAND_CURRENCIES, PAYMENT_TYPES } from '../../../shared/clientOptions.js'
import { request } from '../lib/api.js'
import CountryMultiSelect from './CountryMultiSelect.jsx'
import styles from './BrandFormDialog.module.css'

const EMPTY_FORM = {
  brand: '',
  base_url: '',
  aff_platform: '',
  api_token: '',
  main_geos: [],
  telegram: '',
  financial_email: '',
  payment_type: '',
  currency: '',
  company_name: '',
  company_address: '',
  tax_id: '',
}

// The saved brand as form values: the inputs need strings, not null.
function toForm(brand) {
  const form = {}
  for (const key of Object.keys(EMPTY_FORM)) form[key] = brand[key] ?? ''
  form.main_geos = [...brand.main_geos]
  return form
}

// Adds a brand, or shows and edits the one passed in. The parent mounts this only while it is open.
export default function BrandFormDialog({ brand, onClose, onSaved }) {
  const dialogRef = useRef(null)
  // null until the details are loaded. The list item has no API token, so a form
  // built from it would erase the saved one.
  const [form, setForm] = useState(() => (brand ? null : EMPTY_FORM))
  // The names to choose from; null until loaded.
  const [platformNames, setPlatformNames] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [showToken, setShowToken] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const brandId = brand?.id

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
      request('/api/aff-platforms'),
      brandId ? request(`/api/brands/${brandId}`) : null,
    ])
      .then(([platforms, details]) => {
        if (ignore) return
        const names = new Set(platforms.map(platform => platform.name))
        // A name typed before this was a list may not be in it. Without its
        // option, saving the brand would erase it.
        if (details?.aff_platform) names.add(details.aff_platform)
        setPlatformNames([...names].sort((a, b) => a.localeCompare(b)))
        if (details) setForm(toForm(details))
      })
      .catch(err => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [brandId, attempt])

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setPending(true)
    try {
      const saved = await request(brand ? `/api/brands/${brand.id}` : '/api/brands', {
        method: brand ? 'PUT' : 'POST',
        body: form,
      })
      onSaved(saved)
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  function textField(key, label, props) {
    return (
      <div className={styles.field}>
        <label className={styles.label} htmlFor={`brand-${key}`}>
          {props.required ? `${label} *` : label}
        </label>
        <input
          id={`brand-${key}`}
          className={styles.input}
          type="text"
          value={form[key]}
          onChange={e => set(key, e.target.value)}
          {...props}
        />
      </div>
    )
  }

  function tokenField() {
    const toggleLabel = showToken ? 'Hide API token' : 'Show API token'
    return (
      <div className={styles.field}>
        <label className={styles.label} htmlFor="brand-api_token">API Token</label>
        <div className={styles.tokenRow}>
          <input
            id="brand-api_token"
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

  const title = brand ? 'Brand details' : 'New Brand'
  const submitLabel = brand ? 'Save changes' : 'Add brand'
  const pendingLabel = brand ? 'Saving…' : 'Adding…'

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="brand-form-title" onClose={onClose}>
      <h2 id="brand-form-title" className={styles.title}>{title}</h2>
      {form === null || platformNames === null ? (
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
      ) : (
        <form className={styles.form} onSubmit={handleSubmit} autoComplete="off">
          {textField('brand', 'Brand', { required: true, maxLength: 100, autoFocus: true })}
          {/* type="text", not "url": the browser would reject links typed without https://. */}
          {textField('base_url', 'Base URL', { inputMode: 'url', required: true, maxLength: 500 })}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="brand-aff_platform">Aff Platform</label>
            <select
              id="brand-aff_platform"
              className={styles.input}
              value={form.aff_platform}
              onChange={e => set('aff_platform', e.target.value)}
            >
              <option value="">None</option>
              {platformNames.map(name => (
                <option key={name} value={name}>{name}</option>
              ))}
            </select>
          </div>
          {tokenField()}
          <div className={`${styles.field} ${styles.wide}`}>
            <label className={styles.label} htmlFor="brand-main_geos">Main GEOs *</label>
            <CountryMultiSelect
              id="brand-main_geos"
              value={form.main_geos}
              onChange={codes => set('main_geos', codes)}
            />
          </div>
          {textField('telegram', 'Telegram', { maxLength: 100, placeholder: '@username' })}
          {textField('financial_email', 'Financial Email', { inputMode: 'email', maxLength: 254 })}
          <div className={styles.field}>
            <label className={styles.label} htmlFor="brand-payment_type">Payment Type *</label>
            <select
              id="brand-payment_type"
              className={styles.input}
              value={form.payment_type}
              onChange={e => set('payment_type', e.target.value)}
              required
            >
              <option value="" disabled>Select…</option>
              {PAYMENT_TYPES.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="brand-currency">Currency *</label>
            <select
              id="brand-currency"
              className={styles.input}
              value={form.currency}
              onChange={e => set('currency', e.target.value)}
              required
            >
              <option value="" disabled>Select…</option>
              {BRAND_CURRENCIES.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>
          {textField('company_name', 'Company Name', { maxLength: 100 })}
          {textField('tax_id', 'Tax ID', { maxLength: 100 })}
          <div className={`${styles.field} ${styles.wide}`}>
            <label className={styles.label} htmlFor="brand-company_address">Company Address</label>
            <textarea
              id="brand-company_address"
              className={`${styles.input} ${styles.textarea}`}
              rows={3}
              maxLength={255}
              value={form.company_address}
              onChange={e => set('company_address', e.target.value)}
            />
            <p className={styles.hint}>Company Name, Address and Tax ID are needed to generate invoices.</p>
          </div>
          <div className={`${styles.actions} ${styles.wide}`}>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
            <button className={styles.primary} type="submit" disabled={pending}>
              {pending ? pendingLabel : submitLabel}
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}
