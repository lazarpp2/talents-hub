import { useEffect, useState } from 'react'
import { FaPen, FaTrash } from 'react-icons/fa6'
import { useOutletContext } from 'react-router-dom'
import { PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import ConfirmDeleteDialog from '../components/ConfirmDeleteDialog.jsx'
import PaymentMethodFormDialog from '../components/PaymentMethodFormDialog.jsx'
import { request } from '../lib/api.js'
import { BANK_FIELDS, CRYPTO_FIELDS } from '../lib/paymentFields.js'
import styles from './ClientPaymentDetailsPage.module.css'

export default function ClientPaymentDetailsPage() {
  const { client } = useOutletContext()
  // null until loaded.
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  // The open form as { type, method }, or null. Without method it adds.
  const [form, setForm] = useState(null)
  const [deleting, setDeleting] = useState(null)

  useEffect(() => {
    let ignore = false
    setItems(null)
    setError('')
    request(`/api/clients/${client.id}/payment-methods`)
      .then(data => {
        if (!ignore) setItems(data)
      })
      .catch(err => {
        if (!ignore) setError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [client.id, attempt])

  // Both close only their own dialog: a request can finish after that dialog was
  // cancelled and another one opened.
  function handleSaved(saved, opened) {
    setItems(current => (opened.method
      ? current.map(item => (item.id === saved.id ? saved : item))
      : [saved, ...current]))
    setForm(current => (current === opened ? null : current))
  }

  function handleDeleted(id) {
    setItems(current => current.filter(item => item.id !== id))
    setDeleting(current => (current?.id === id ? null : current))
  }

  function renderCard(item) {
    const typeLabel = labelFor(PAYMENT_TYPES, item.type)
    const fields = item.type === 'crypto' ? CRYPTO_FIELDS : BANK_FIELDS
    return (
      <section key={item.id} className={styles.card} aria-labelledby={`payment-method-${item.id}`}>
        <div className={styles.cardHeader}>
          <h3 id={`payment-method-${item.id}`} className={styles.cardTitle}>{typeLabel}</h3>
          <div className={styles.cardActions}>
            <button
              className={styles.iconButton}
              type="button"
              aria-label={`Edit ${typeLabel}`}
              title={`Edit ${typeLabel}`}
              onClick={() => setForm({ type: item.type, method: item })}
            >
              <FaPen aria-hidden="true" />
            </button>
            <button
              className={styles.iconButton}
              type="button"
              aria-label={`Delete ${typeLabel}`}
              title={`Delete ${typeLabel}`}
              onClick={() => setDeleting(item)}
            >
              <FaTrash aria-hidden="true" />
            </button>
          </div>
        </div>
        <dl className={styles.list}>
          {fields.map(({ name, label, multiline }) => (
            <div key={name} className={styles.item}>
              <dt className={styles.label}>{label}</dt>
              <dd className={multiline ? `${styles.value} ${styles.multiline}` : styles.value}>
                {item[name] ?? <span className={styles.muted}>—</span>}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    )
  }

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
    if (!items) return <p className={styles.muted}>Loading payment details…</p>
    if (items.length === 0) return <p className={styles.muted}>No payment details yet.</p>
    return <div className={styles.grid}>{items.map(renderCard)}</div>
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h2 className={styles.title}>Payment Details</h2>
        {items && (
          <div className={styles.headerActions}>
            <button className={styles.button} type="button" onClick={() => setForm({ type: 'crypto' })}>
              Add Crypto
            </button>
            <button className={styles.button} type="button" onClick={() => setForm({ type: 'bank' })}>
              Add Bank
            </button>
          </div>
        )}
      </div>
      {renderContent()}
      {form && (
        <PaymentMethodFormDialog
          clientId={client.id}
          type={form.type}
          method={form.method}
          onClose={() => setForm(null)}
          onSaved={saved => handleSaved(saved, form)}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          key={deleting.id}
          title="Delete payment details"
          path={`/api/clients/${client.id}/payment-methods/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => handleDeleted(deleting.id)}
        >
          {deleting.type === 'crypto'
            ? `Delete the ${deleting.currency} wallet ${deleting.wallet}? This cannot be undone.`
            : `Delete the bank account ${deleting.iban}? This cannot be undone.`}
        </ConfirmDeleteDialog>
      )}
    </div>
  )
}
