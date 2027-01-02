import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import DealAccumulatedTable from '../components/DealAccumulatedTable.jsx'
import GenerateInvoiceDialog from '../components/GenerateInvoiceDialog.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

const rowKey = row => `${row.brand_id}-${row.client_id}-${row.receiver}-${row.currency}`

// Accumulated Deals of one section of the new flow. apiPath lists the totals, and invoices of them
// are posted to apiPath/invoices. backTo is this page, where a generated invoice links back to.
// Give each section's route its own key.
export default function DealAccumulatedPage({ apiPath, amountLabel, backTo, emptyText }) {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  // The row an invoice is being generated for, or null.
  const [generating, setGenerating] = useState(null)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await request(apiPath))
    } catch (err) {
      setError(err.message)
    }
  }, [apiPath])

  useEffect(() => {
    document.title = 'Talents Hub — Accumulated Deals'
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
    if (!rows) return <p className={styles.muted}>Loading accumulated deals…</p>
    if (rows.length === 0) return <p className={styles.muted}>{emptyText}</p>
    return (
      <DealAccumulatedTable
        rows={rows}
        rowKey={rowKey}
        amountLabel={amountLabel}
        onGenerate={setGenerating}
      />
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Accumulated Deals</h2>
          {rows && (
            <p className={styles.muted}>{rows.length} {rows.length === 1 ? 'row' : 'rows'}</p>
          )}
        </div>
      </div>
      {renderContent()}
      {generating && (
        <GenerateInvoiceDialog
          key={rowKey(generating)}
          item={{ ...generating, payment_recipient: generating.receiver }}
          path={`${apiPath}/invoices`}
          reference={{
            brand_id: generating.brand_id,
            client_id: generating.client_id,
            currency: generating.currency,
          }}
          receivers={[generating.receiver]}
          subtitle={generating.streamer ? `${generating.brand} · ${generating.streamer}` : generating.brand}
          onClose={() => setGenerating(null)}
          onSaved={load}
          onCreated={invoice => navigate(`/app/deal-invoices/${invoice.id}`, {
            state: { backTo, backLabel: 'Accumulated Deals' },
          })}
        />
      )}
    </div>
  )
}
