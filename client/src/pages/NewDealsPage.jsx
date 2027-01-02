import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import GenerateInvoiceDialog from '../components/GenerateInvoiceDialog.jsx'
import NewDealsTable from '../components/NewDealsTable.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

export default function NewDealsPage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  // The row an invoice is being generated for, or null.
  const [generating, setGenerating] = useState(null)
  const [accumulating, setAccumulating] = useState(false)
  // Kept apart from `error`, which replaces the table.
  const [accumulateError, setAccumulateError] = useState('')
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await request('/api/fix-fees/deals'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — New Deals'
    load()
  }, [load])

  async function handleAccumulate(row) {
    setAccumulateError('')
    setAccumulating(true)
    try {
      await request('/api/fix-fees/deals/accumulate', {
        method: 'POST',
        body: { deal_id: row.deal_id },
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
    if (!rows) return <p className={styles.muted}>Loading deals…</p>
    if (rows.length === 0) {
      return (
        <p className={styles.muted}>
          No deals with a Fix Fee yet. Create one from <Link className={styles.link} to="/app/clients">Clients</Link>.
        </p>
      )
    }
    return (
      <NewDealsTable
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
          <h2 className={styles.title}>New Deals</h2>
          {rows && (
            <p className={styles.muted}>{rows.length} {rows.length === 1 ? 'deal' : 'deals'}</p>
          )}
        </div>
      </div>
      {accumulateError && <p className={styles.error} role="alert">{accumulateError}</p>}
      {renderContent()}
      {generating && (
        <GenerateInvoiceDialog
          key={generating.deal_id}
          item={{ ...generating, payment_recipient: generating.receiver }}
          path="/api/fix-fees/deals/invoices"
          reference={{ deal_id: generating.deal_id }}
          receivers={generating.receiver ? [generating.receiver] : undefined}
          subtitle={`${generating.streamer} · ${generating.brand}`}
          onClose={() => setGenerating(null)}
          onSaved={load}
          onCreated={invoice => navigate(`/app/deal-invoices/${invoice.id}`, {
            state: { backTo: '/app/fix-fees/new-deals', backLabel: 'New Deals' },
          })}
        />
      )}
    </div>
  )
}
