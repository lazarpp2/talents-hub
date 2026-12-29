import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ForInvoiceTable from '../components/ForInvoiceTable.jsx'
import GenerateInvoiceDialog from '../components/GenerateInvoiceDialog.jsx'
import { request } from '../lib/api.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTabPage.module.css'

export default function ForInvoicesPage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  // The row an invoice is being generated for, or null.
  const [generating, setGenerating] = useState(null)
  const navigate = useNavigate()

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
          Months whose revenue Talents takes are in Our Invoices, under <Link className={styles.link} to="/app/our-invoices/revenue">Revenue</Link>.
        </p>
      )
    }
    return <ForInvoiceTable rows={rows} onGenerate={setGenerating} />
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
      {generating && (
        <GenerateInvoiceDialog
          key={generating.id}
          item={generating}
          path="/api/invoices/month-closures"
          reference={{ month_closure_id: generating.id }}
          subtitle={`${generating.streamer} · ${generating.brand} · ${formatMonth(generating.month)}`}
          onClose={() => setGenerating(null)}
          onSaved={load}
          onCreated={() => navigate('/app/invoicing/invoices')}
        />
      )}
    </div>
  )
}
