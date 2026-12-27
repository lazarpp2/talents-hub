import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ForInvoiceTable from '../components/ForInvoiceTable.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

export default function ForInvoicesPage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const closures = await request('/api/month-closures')
      setRows(closures.for_invoice)
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — For Invoices'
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
    if (!rows) return <p className={styles.muted}>Loading rows for invoice…</p>
    if (rows.length === 0) {
      return (
        <p className={styles.muted}>
          Nothing to invoice yet. Close a month in <Link className={styles.link} to="/app/invoicing/month-closure">Month Closure</Link>.
        </p>
      )
    }
    return <ForInvoiceTable rows={rows} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>For Invoices</h2>
          {rows && (
            <p className={styles.muted}>{rows.length} {rows.length === 1 ? 'row' : 'rows'}</p>
          )}
        </div>
      </div>
      {renderContent()}
    </div>
  )
}
