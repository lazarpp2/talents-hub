import { useCallback, useEffect, useState } from 'react'
import ClosedMonthsTable from '../components/ClosedMonthsTable.jsx'
import ForInvoiceTable from '../components/ForInvoiceTable.jsx'
import MonthClosureDialog from '../components/MonthClosureDialog.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

export default function MonthClosurePage() {
  const [closures, setClosures] = useState(null)
  const [error, setError] = useState('')
  const [closing, setClosing] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      setClosures(await request('/api/month-closures'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Month Closure'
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
    if (!closures) return <p className={styles.muted}>Loading closed months…</p>
    if (closures.months.length === 0) {
      return <p className={styles.muted}>No months closed yet.</p>
    }
    return <ClosedMonthsTable months={closures.months} />
  }

  function renderForInvoice() {
    const rows = closures.for_invoice
    return (
      <section className={styles.section}>
        <div className={styles.heading}>
          <h3 className={styles.title}>For Invoice</h3>
          <p className={styles.muted}>{rows.length} {rows.length === 1 ? 'row' : 'rows'}</p>
        </div>
        {rows.length === 0
          ? <p className={styles.muted}>Nothing to invoice yet.</p>
          : <ForInvoiceTable rows={rows} />}
      </section>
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
      {renderContent()}
      {closures && !error && renderForInvoice()}
      {closing && <MonthClosureDialog onClose={() => setClosing(false)} onSaved={load} />}
    </div>
  )
}
