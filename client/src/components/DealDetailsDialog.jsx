import { useEffect, useRef, useState } from 'react'
import { FaEye, FaEyeSlash } from 'react-icons/fa6'
import { PAYMENT_RECIPIENTS, PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { request } from '../lib/api.js'
import { formatNumber, formatPercent } from '../lib/deals.js'
import { BANK_FIELDS, CRYPTO_FIELDS } from '../lib/paymentFields.js'
import CountryFlag from './CountryFlag.jsx'
import styles from './DealDetailsDialog.module.css'

function Item({ label, className, children }) {
  return (
    <div className={className ? `${styles.item} ${className}` : styles.item}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children ?? <span className={styles.muted}>—</span>}</dd>
    </div>
  )
}

// Shows the whole deal, read-only. The parent mounts this only while it is open.
export default function DealDetailsDialog({ deal, onClose }) {
  const dialogRef = useRef(null)
  // null until the details are loaded. The list item has no API token.
  const [details, setDetails] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [showToken, setShowToken] = useState(false)
  const dealId = deal.id

  // No close() in a cleanup: StrictMode runs effects twice, and the close event
  // from the first cleanup would call onClose and shut the dialog at once.
  // Close is the only button at this point, so showModal() focuses it.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    let ignore = false
    setLoadError('')
    request(`/api/deals/${dealId}`)
      .then(data => {
        if (!ignore) setDetails(data)
      })
      .catch(err => {
        if (!ignore) setLoadError(err.message)
      })
    return () => {
      ignore = true
    }
  }, [dealId, attempt])

  function token() {
    if (!details.api_token) return null
    const toggleLabel = showToken ? 'Hide API token' : 'Show API token'
    return (
      <span className={styles.tokenRow}>
        <span className={styles.token}>{showToken ? details.api_token : '••••••••'}</span>
        <button
          className={styles.iconButton}
          type="button"
          onClick={() => setShowToken(shown => !shown)}
          aria-label={toggleLabel}
          title={toggleLabel}
        >
          {showToken ? <FaEyeSlash aria-hidden="true" /> : <FaEye aria-hidden="true" />}
        </button>
      </span>
    )
  }

  return (
    <dialog ref={dialogRef} className={styles.dialog} aria-labelledby="deal-details-title" onClose={onClose}>
      <h2 id="deal-details-title" className={styles.title}>Deal details</h2>
      {details && (
        <>
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Deal Terms</h3>
            <dl className={styles.list}>
              <Item label="Username">{details.username}</Item>
              <Item label="Streamer">{details.streamer}</Item>
              <Item label="Streamer Main GEO"><CountryFlag code={details.main_geo} /></Item>
              <Item label="Brand">{details.brand}</Item>
              <Item label="CPA">{formatNumber(details.cpa)}</Item>
              <Item label="RS%">{formatPercent(details.rs_percent)}</Item>
              <Item label="Fix Fee">{formatNumber(details.fix_fee)}</Item>
              <Item label="Committed Streams">{formatNumber(details.streams_committed)}</Item>
              <Item label="KPI / Description" className={`${styles.wide} ${styles.preWrap}`}>
                {details.description || null}
              </Item>
            </dl>
          </section>
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>API Setup</h3>
            <dl className={styles.list}>
              {/* Plain text, not a link: it is an API address. */}
              <Item label="Base URL">{details.base_url || null}</Item>
              <Item label="API Token">{token()}</Item>
            </dl>
          </section>
          <section className={styles.section}>
            <h3 className={styles.sectionTitle}>Payments</h3>
            <dl className={styles.list}>
              <Item label="Payment Recipient">
                {labelFor(PAYMENT_RECIPIENTS, details.payment_recipient)}
              </Item>
              {details.payment_recipient === 'streamer' && (
                <Item label="Payment Method">
                  {details.payment_method && labelFor(PAYMENT_TYPES, details.payment_method.type)}
                </Item>
              )}
              {details.payment_method &&
                (details.payment_method.type === 'crypto' ? CRYPTO_FIELDS : BANK_FIELDS).map(field => (
                  <Item
                    key={field.name}
                    label={field.label}
                    className={field.multiline ? `${styles.wide} ${styles.preWrap}` : undefined}
                  >
                    {details.payment_method[field.name]}
                  </Item>
                ))}
            </dl>
          </section>
        </>
      )}
      <div className={styles.actions}>
        {!details && (loadError ? (
          <>
            <p className={styles.error} role="alert">{loadError}</p>
            <button className={styles.button} type="button" onClick={() => setAttempt(count => count + 1)}>
              Try again
            </button>
          </>
        ) : (
          <p className={styles.loading}>Loading deal…</p>
        ))}
        <button className={styles.button} type="button" onClick={onClose}>Close</button>
      </div>
    </dialog>
  )
}
