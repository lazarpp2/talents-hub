import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import InvoicesTable from '../components/InvoicesTable.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setInvoices(await request('/api/invoices'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Invoices'
    load()
  }, [load])

  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={load}>Try again</button>
        </div>
      )
    }
    if (!invoices) return <p className={styles.muted}>Loading invoices…</p>
    if (invoices.length === 0) {
      return (
        <p className={styles.muted}>
          No invoices yet. Generate one from <Link className={styles.link} to="/app/invoicing/fix-fees">Fix Fees</Link>.
        </p>
      )
    }
    return <InvoicesTable invoices={invoices} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Invoices</h2>
          {invoices && (
            <p className={styles.muted}>{invoices.length} {invoices.length === 1 ? 'invoice' : 'invoices'}</p>
          )}
        </div>
      </div>
      {renderContent()}
    </div>
  )
}
