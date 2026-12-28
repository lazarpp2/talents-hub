import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import GenerateOurInvoiceDialog from '../components/GenerateOurInvoiceDialog.jsx'
import RequestPaymentDialog from '../components/RequestPaymentDialog.jsx'
import RevenueTable from '../components/RevenueTable.jsx'
import { request } from '../lib/api.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTabPage.module.css'

export default function RevenuePage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  // The row an invoice is being generated for, or null.
  const [generating, setGenerating] = useState(null)
  const [accumulating, setAccumulating] = useState(false)
  // Kept apart from `error`, which replaces the table.
  const [accumulateError, setAccumulateError] = useState('')
  const [requesting, setRequesting] = useState(false)
  const navigate = useNavigate()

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

  async function handleAccumulate(row) {
    setAccumulateError('')
    setAccumulating(true)
    try {
      await request('/api/our-invoices/accumulate', {
        method: 'POST',
        body: { source: row.source, source_id: row.source_id },
      })
      await load()
    } catch (err) {
      setAccumulateError(err.message)
    } finally {
      setAccumulating(false)
    }
  }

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
          No revenue yet. Generate a Fix Fee invoice in <Link className={styles.link} to="/app/invoicing/fix-fees">Fix Fees</Link> or close a month in <Link className={styles.link} to="/app/invoicing/month-closure">Month Closure</Link>. Rows you accumulated are in <Link className={styles.link} to="/app/our-invoices/accumulated">Accumulated Revenue</Link>.
        </p>
      )
    }
    return (
      <RevenueTable
        rows={rows}
        onGenerate={setGenerating}
        onAccumulate={handleAccumulate}
        accumulating={accumulating}
      />
    )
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
        <button className={styles.primary} type="button" onClick={() => setRequesting(true)}>
          Request Payment from Client
        </button>
      </div>
      {accumulateError && <p className={styles.error} role="alert">{accumulateError}</p>}
      {renderContent()}
      {generating && (
        <GenerateOurInvoiceDialog
          key={`${generating.source}-${generating.source_id}`}
          item={generating}
          subtitle={`${generating.streamer} · ${generating.brand} · ${formatMonth(generating.month)}`}
          type={generating.source === 'fix_fee' ? 'Fix Fee' : 'Revenue'}
          path="/api/our-invoices"
          body={{ source: generating.source, source_id: generating.source_id }}
          onClose={() => setGenerating(null)}
          onSaved={load}
        />
      )}
      {requesting && (
        <RequestPaymentDialog
          onClose={() => setRequesting(false)}
          onCreated={() => navigate('/app/our-invoices/invoices')}
        />
      )}
    </div>
  )
}
