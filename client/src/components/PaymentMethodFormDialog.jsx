import { useEffect, useRef, useState } from 'react'
import { request } from '../lib/api.js'
import { BANK_FIELDS, CRYPTO_FIELDS } from '../lib/paymentFields.js'
import styles from './PaymentMethodFormDialog.module.css'

// Kept here, not in the field lists: the same fields are optional on the business's own page.
const REQUIRED = {
  crypto: ['currency', 'wallet', 'network'],
  bank: ['iban'],
}

// The parent mounts this only while it is open. For a client (clientId), without method it adds,
// with one it edits. With business it saves the business's own box of that type instead: method
// only prefills the fields, so a half-filled box is completed, and the save replaces the whole box.
// onSaved is called even if the dialog was cancelled meanwhile: the server has saved it.
export default function PaymentMethodFormDialog({
  clientId,
  type,
  method,
  business = false,
  onClose,
  onSaved,
}) {
  const dialogRef = useRef(null)
  const fields = type === 'crypto' ? CRYPTO_FIELDS : BANK_FIELDS
  const [form, setForm] = useState(() =>
    Object.fromEntries(fields.map(({ name }) => [name, method?.[name] ?? ''])),
  )
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  // No close() in a cleanup: see ClientFormDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setPending(true)
    const path = `/api/clients/${clientId}/payment-methods`
    function save() {
      if (business) return request(`/api/payment-details/${type}`, { method: 'PUT', body: form })
      if (method) return request(`${path}/${method.id}`, { method: 'PUT', body: form })
      return request(path, { method: 'POST', body: { type, ...form } })
    }
    try {
      onSaved(await save())
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  const editing = Boolean(method) && !business
  const title = `${editing ? 'Edit' : 'Add'} ${type === 'crypto' ? 'Crypto' : 'Bank'}`

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="payment-method-form-title" onClose={onClose}>
      <h2 id="payment-method-form-title" className={styles.title}>{title}</h2>
      <form className={styles.form} onSubmit={handleSubmit} autoComplete="off">
        {fields.map(({ name, label, maxLength, multiline }, index) => {
          const Control = multiline ? 'textarea' : 'input'
          const required = REQUIRED[type].includes(name)
          return (
            <div key={name} className={styles.field}>
              <label className={styles.label} htmlFor={`payment-method-${name}`}>
                {label}{required && ' *'}
              </label>
              <Control
                id={`payment-method-${name}`}
                className={multiline ? `${styles.input} ${styles.textarea}` : styles.input}
                {...(multiline ? { rows: 3 } : { type: 'text' })}
                value={form[name]}
                onChange={e => setForm(current => ({ ...current, [name]: e.target.value }))}
                required={required}
                maxLength={maxLength}
                spellCheck={false}
                autoFocus={index === 0}
              />
            </div>
          )
        })}
        <div className={styles.actions}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          <button className={styles.primary} type="submit" disabled={pending}>
            {editing
              ? (pending ? 'Saving…' : 'Save changes')
              : (pending ? 'Adding…' : 'Add')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
