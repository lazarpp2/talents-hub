import { useId, useState } from 'react'
import { request } from '../lib/api.js'
import styles from './PaymentDetailsForm.module.css'

// The API sends null for an empty field, the inputs need ''.
function toForm(fields, values) {
  return Object.fromEntries(fields.map(({ name }) => [name, values[name] ?? '']))
}

export default function PaymentDetailsForm({ title, path, fields, values }) {
  const id = useId()
  const [form, setForm] = useState(() => toForm(fields, values))
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  function clearResult() {
    setSaved(false)
    setError('')
  }

  function handleChange(name, value) {
    clearResult()
    setForm(current => ({ ...current, [name]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    clearResult()
    setPending(true)
    try {
      setForm(toForm(fields, await request(path, { method: 'PUT', body: form })))
      setSaved(true)
    } catch (err) {
      setError(err.message)
    }
    setPending(false)
  }

  return (
    <section className={styles.card} aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`} className={styles.title}>{title}</h3>
      <form onSubmit={handleSubmit} autoComplete="off">
        {/* Disabled while saving, so the response cannot overwrite newer typing. */}
        <fieldset className={styles.fields} disabled={pending}>
          {fields.map(({ name, label, maxLength, multiline }) => {
            const Control = multiline ? 'textarea' : 'input'
            return (
              <div key={name} className={styles.field}>
                <label className={styles.label} htmlFor={`${id}-${name}`}>{label}</label>
                <Control
                  id={`${id}-${name}`}
                  className={multiline ? `${styles.input} ${styles.textarea}` : styles.input}
                  {...(multiline ? { rows: 3 } : { type: 'text' })}
                  value={form[name]}
                  onChange={e => handleChange(name, e.target.value)}
                  maxLength={maxLength}
                  spellCheck={false}
                />
              </div>
            )
          })}
          <div className={styles.actions}>
            <button className={styles.primary} type="submit">
              {pending ? 'Saving…' : 'Save'}
            </button>
            {saved && <p className={styles.saved} role="status">Saved</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
          </div>
        </fieldset>
      </form>
    </section>
  )
}
