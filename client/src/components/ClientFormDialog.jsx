import { useEffect, useRef, useState } from 'react'
import { CLIENT_TYPES, DEAL_MODELS, PAYMENT_TYPES } from '../../../shared/clientOptions.js'
import { request } from '../lib/api.js'
import { COUNTRIES } from '../lib/countries.js'
import CountryMultiSelect from './CountryMultiSelect.jsx'
import styles from './ClientFormDialog.module.css'

const EMPTY_FORM = {
  username: '',
  streamer: '',
  telegram_contact: '',
  channel_url: '',
  instagram_url: '',
  discord_url: '',
  telegram_url: '',
  deal_model: '',
  type: '',
  crypto_brands: '', // 'yes' or 'no' here, a boolean in the API
  payment_type: '',
  main_geo: '',
  other_geos: [],
}

const CRYPTO_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

const COUNTRY_OPTIONS = COUNTRIES.map(({ code, name }) => ({ value: code, label: `${name} (${code})` }))

// The saved client as form values: the inputs need strings, not null or a boolean.
function toForm(client) {
  const form = {}
  for (const key of Object.keys(EMPTY_FORM)) form[key] = client[key] ?? ''
  form.crypto_brands = client.crypto_brands ? 'yes' : 'no'
  form.other_geos = [...client.other_geos]
  return form
}

// Adds a client, or edits the one passed in. The parent mounts this only while it is open.
export default function ClientFormDialog({ client, onClose, onSaved }) {
  const dialogRef = useRef(null)
  const [form, setForm] = useState(() => (client ? toForm(client) : EMPTY_FORM))
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  // No close() in a cleanup: StrictMode runs effects twice, and the close event
  // from the first cleanup would call onClose and shut the dialog at once.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  const set = (key, value) => setForm(current => ({ ...current, [key]: value }))

  function setMainGeo(code) {
    setForm(current => ({
      ...current,
      main_geo: code,
      other_geos: current.other_geos.filter(other => other !== code),
    }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setPending(true)
    try {
      const saved = await request(client ? `/api/clients/${client.id}` : '/api/clients', {
        method: client ? 'PUT' : 'POST',
        body: { ...form, crypto_brands: form.crypto_brands === 'yes' },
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
        <label className={styles.label} htmlFor={`client-${key}`}>
          {props.required ? `${label} *` : label}
        </label>
        <input
          id={`client-${key}`}
          className={styles.input}
          type="text"
          value={form[key]}
          onChange={e => set(key, e.target.value)}
          {...props}
        />
      </div>
    )
  }

  // type="text", not "url": the browser would reject links typed without https://.
  const linkField = (key, label, required = false) =>
    textField(key, label, { inputMode: 'url', maxLength: 500, required })

  // Every select is required.
  function selectField(key, label, options, onChange = value => set(key, value)) {
    return (
      <div className={styles.field}>
        <label className={styles.label} htmlFor={`client-${key}`}>{label} *</label>
        <select
          id={`client-${key}`}
          className={styles.input}
          value={form[key]}
          onChange={e => onChange(e.target.value)}
          required
        >
          <option value="" disabled>Select…</option>
          {options.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </div>
    )
  }

  const title = client ? 'Edit client' : 'Add client'
  const submitLabel = client ? 'Save changes' : 'Add client'
  const pendingLabel = client ? 'Saving…' : 'Adding…'

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="client-form-title" onClose={onClose}>
      <h2 id="client-form-title" className={styles.title}>{title}</h2>
      <form className={styles.form} onSubmit={handleSubmit} autoComplete="off">
        {textField('username', 'Username', { required: true, maxLength: 100, autoFocus: true })}
        {textField('streamer', 'Streamer', { required: true, maxLength: 100 })}
        {textField('telegram_contact', 'Telegram Contact', { maxLength: 100, placeholder: '@username' })}
        {linkField('channel_url', 'Link to Channel', true)}
        {linkField('instagram_url', 'Link to Instagram')}
        {linkField('discord_url', 'Link to Discord')}
        {linkField('telegram_url', 'Link to Telegram')}
        {selectField('deal_model', 'Deal Model', DEAL_MODELS)}
        {selectField('type', 'Type', CLIENT_TYPES)}
        {selectField('crypto_brands', 'Crypto Brands', CRYPTO_OPTIONS)}
        {selectField('payment_type', 'Payment Type', PAYMENT_TYPES)}
        {selectField('main_geo', 'Main GEO', COUNTRY_OPTIONS, setMainGeo)}
        <div className={`${styles.field} ${styles.wide}`}>
          <label className={styles.label} htmlFor="client-other_geos">Other GEOs</label>
          <CountryMultiSelect
            id="client-other_geos"
            value={form.other_geos}
            onChange={codes => set('other_geos', codes)}
            exclude={form.main_geo}
          />
        </div>
        <div className={`${styles.actions} ${styles.wide}`}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          <button className={styles.primary} type="submit" disabled={pending}>
            {pending ? pendingLabel : submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  )
}
