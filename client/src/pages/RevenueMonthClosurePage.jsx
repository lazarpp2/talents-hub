import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import ClosedMonthsTable from '../components/ClosedMonthsTable.jsx'
import GenerateInvoiceDialog from '../components/GenerateInvoiceDialog.jsx'
import MonthClosureDialog from '../components/MonthClosureDialog.jsx'
import RevenueDealsTable from '../components/RevenueDealsTable.jsx'
import { request } from '../lib/api.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTabPage.module.css'

const API_PATH = '/api/revenue/month-closures'

export default function RevenueMonthClosurePage() {
  // { months, deals }, or null until loaded.
  const [closures, setClosures] = useState(null)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)
  // The row an invoice is being generated for, or null.
  const [generating, setGenerating] = useState(null)
  const [accumulating, setAccumulating] = useState(false)
  // Kept apart from `error`, which replaces the tables.
  const [accumulateError, setAccumulateError] = useState('')
  const navigate = useNavigate()

  const load = useCallback(async () => {
    setError('')
    try {
      setClosures(await request(API_PATH))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Month Closure'
    load()
  }, [load])

  async function handleAccumulate(row) {
    setAccumulateError('')
    setAccumulating(true)
    try {
      await request(`${API_PATH}/accumulate`, { method: 'POST', body: { closure_id: row.id } })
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
    if (!closures) return <p className={styles.muted}>Loading closed months…</p>
    if (closures.months.length === 0) {
      return <p className={styles.muted}>No months closed yet.</p>
    }
    return (
      <>
        <ClosedMonthsTable months={closures.months} showShare />
        <h3 className={styles.title}>Closed deals</h3>
        <RevenueDealsTable
          rows={closures.deals}
          onGenerate={setGenerating}
          onAccumulate={handleAccumulate}
          accumulating={accumulating}
        />
      </>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Month Closure</h2>
        </div>
        <button className={styles.primary} type="button" onClick={() => setClosing(true)}>
          Month Closure
        </button>
      </div>
      {accumulateError && <p className={styles.error} role="alert">{accumulateError}</p>}
      {renderContent()}
      {closing && (
        <MonthClosureDialog basePath={API_PATH} onClose={() => setClosing(false)} onSaved={load} />
      )}
      {generating && (
        <GenerateInvoiceDialog
          key={generating.id}
          item={{ ...generating, payment_recipient: generating.receiver }}
          path={`${API_PATH}/invoices`}
          reference={{ closure_id: generating.id }}
          receivers={[generating.receiver]}
          subtitle={`${generating.streamer} · ${generating.brand} · ${formatMonth(generating.month)}`}
          onClose={() => setGenerating(null)}
          onSaved={load}
          onCreated={invoice => navigate(`/app/deal-invoices/${invoice.id}`, {
            state: { backTo: '/app/revenue/month-closure', backLabel: 'Month Closure' },
          })}
        />
      )}
    </div>
  )
}
