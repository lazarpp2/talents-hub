import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import GenerateOurInvoiceDialog from '../components/GenerateOurInvoiceDialog.jsx'
import RevenueTable from '../components/RevenueTable.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

export default function RevenuePage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  // The row an invoice is being generated for, or null.
  const [generating, setGenerating] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await request('/api/our-invoices/revenue'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Revenue'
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
    if (!rows) return <p className={styles.muted}>Loading revenue…</p>
    if (rows.length === 0) {
      return (
        <p className={styles.muted}>
          No revenue yet. Generate a Fix Fee invoice in <Link className={styles.link} to="/app/invoicing/fix-fees">Fix Fees</Link> or close a month in <Link className={styles.link} to="/app/invoicing/month-closure">Month Closure</Link>.
        </p>
      )
    }
    return <RevenueTable rows={rows} onGenerate={setGenerating} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Revenue</h2>
          {rows && (
            <p className={styles.muted}>{rows.length} {rows.length === 1 ? 'row' : 'rows'}</p>
          )}
        </div>
      </div>
      {renderContent()}
      {generating && (
        <GenerateOurInvoiceDialog
          key={`${generating.source}-${generating.source_id}`}
          item={generating}
          onClose={() => setGenerating(null)}
          onSaved={load}
        />
      )}
    </div>
  )
}
