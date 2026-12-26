import { useEffect, useRef, useState } from 'react'
import { PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { request } from '../lib/api.js'
import { paymentMethodSummary } from '../lib/paymentFields.js'
import PaymentMethodFormDialog from './PaymentMethodFormDialog.jsx'
import styles from './PaymentMethodPickerDialog.module.css'

// Chooses one of the client's payment methods, and adds one. The parent mounts this only while
// it is open. selected is the chosen method or null.
export default function PaymentMethodPickerDialog({ client, selected, onClose, onChoose }) {
  const dialogRef = useRef(null)
  // null until loaded.
  const [items, setItems] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [selectedId, setSelectedId] = useState(selected?.id ?? null)
  // The open add form as { type }, or null.
  const [form, setForm] = useState(null)
  const selectedItem = items?.find(item => item.id === selectedId)

  // No close() in a cleanup: see NewDealDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    let ignore = false
    setItems(null)
    setLoadError('')
    request(`/api/clients/${client.id}/payment-methods`)
      .then(data => {
        if (!ignore) setItems(data)
      })
      .catch(err => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [client.id, attempt])

  // Closes only its own form: a request can finish after that form was cancelled and another
  // one opened.
  function handleSaved(saved, opened) {
    setItems(current => [saved, ...current])
    setSelectedId(saved.id)
    setForm(current => (current === opened ? null : current))
  }

  function handleUse() {
    onChoose(selectedItem)
    dialogRef.current.close()
  }

  function renderContent() {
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
    if (!items) return <p className={styles.muted}>Loading payment methods…</p>
    return (
      <>
        {items.length === 0 ? (
          <p className={styles.muted}>No payment methods yet. Add one to continue.</p>
        ) : (
          <fieldset className={styles.options}>
            <legend>Pay the streamer to</legend>
            {items.map(item => (
              <label key={item.id} className={styles.option}>
                <input
                  type="radio"
                  name="payment_method"
                  value={item.id}
                  checked={selectedId === item.id}
                  onChange={() => setSelectedId(item.id)}
                />
                <span className={styles.optionText}>
                  <span className={styles.optionType}>{labelFor(PAYMENT_TYPES, item.type)}</span>
                  <span>{paymentMethodSummary(item)}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <div className={styles.addButtons}>
          <button className={styles.button} type="button" onClick={() => setForm({ type: 'crypto' })}>
            Add Crypto
          </button>
          <button className={styles.button} type="button" onClick={() => setForm({ type: 'bank' })}>
            Add Bank
          </button>
        </div>
      </>
    )
  }

  // The form is next to the picker, not inside it: React passes a close event on to parents.
  return (
    <>
      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby="payment-method-picker-title"
        onClose={onClose}
      >
        <h2 id="payment-method-picker-title" className={styles.title}>Choose payment method</h2>
        <p className={styles.subtitle}>{client.username} ({client.streamer})</p>
        {renderContent()}
        <div className={styles.actions}>
          <button className={styles.button} type="button" onClick={() => dialogRef.current.close()}>
            Cancel
          </button>
          {items?.length > 0 && (
            <button className={styles.primary} type="button" onClick={handleUse} disabled={!selectedItem}>
              Use this method
            </button>
          )}
        </div>
      </dialog>
      {form && (
        <PaymentMethodFormDialog
          clientId={client.id}
          type={form.type}
          onClose={() => setForm(null)}
          onSaved={saved => handleSaved(saved, form)}
        />
      )}
    </>
  )
}
