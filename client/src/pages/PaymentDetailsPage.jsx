import { useCallback, useEffect, useState } from 'react'
import PaymentDetailsForm from '../components/PaymentDetailsForm.jsx'
import { request } from '../lib/api.js'
import { BANK_FIELDS, CRYPTO_FIELDS } from '../lib/paymentFields.js'
import styles from './PaymentDetailsPage.module.css'

export default function PaymentDetailsPage() {
  const [details, setDetails] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setDetails(await request('/api/payment-details'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Payment Details'
    load()
  }, [load])

  // No form before the load succeeds: a save replaces the whole box, so an empty one
  // could erase saved details.
  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={load}>Try again</button>
        </div>
      )
    }
    if (!details) return <p className={styles.muted}>Loading payment details…</p>
    return (
      <div className={styles.grid}>
        <PaymentDetailsForm
          title="Crypto"
          path="/api/payment-details/crypto"
          fields={CRYPTO_FIELDS}
          values={details.crypto}
        />
        <PaymentDetailsForm
          title="Bank"
          path="/api/payment-details/bank"
          fields={BANK_FIELDS}
          values={details.bank}
        />
      </div>
    )
  }

  return (
    <div className={styles.page}>
      <h2 className={styles.title}>Payment Details</h2>
      {renderContent()}
    </div>
  )
}
