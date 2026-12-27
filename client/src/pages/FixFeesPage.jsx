import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import FixFeesTable from '../components/FixFeesTable.jsx'
import GenerateInvoiceDialog from '../components/GenerateInvoiceDialog.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

export default function FixFeesPage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  // The row an invoice is being generated for, or null.
  const [generating, setGenerating] = useState(null)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await request('/api/invoices/fix-fees'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Fix Fees'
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
    if (!rows) return <p className={styles.muted}>Loading fix fees…</p>
    if (rows.length === 0) {
      return <p className={styles.muted}>No deals with a Fix Fee yet.</p>
    }
    return <FixFeesTable rows={rows} onGenerate={setGenerating} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Fix Fees</h2>
          {rows && (
            <p className={styles.muted}>{rows.length} {rows.length === 1 ? 'deal' : 'deals'}</p>
          )}
        </div>
      </div>
      {renderContent()}
      {generating && (
        <GenerateInvoiceDialog
          key={generating.deal_id}
          item={generating}
          path="/api/invoices/fix-fees"
          reference={{ deal_id: generating.deal_id }}
          subtitle={`${generating.streamer} · ${generating.brand}`}
          onClose={() => setGenerating(null)}
          onSaved={load}
          onCreated={() => navigate('/app/invoicing/invoices')}
        />
      )}
    </div>
  )
}
