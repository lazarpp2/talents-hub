import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import GenerateOurInvoiceDialog from '../components/GenerateOurInvoiceDialog.jsx'
import TalentsBrandsTable from '../components/TalentsBrandsTable.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

export default function TalentsBrandsPage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  // The row an invoice is being generated for, or null.
  const [generating, setGenerating] = useState(null)
  // The brand an invoice was just generated for, or ''. Its row leaves the list.
  const [generated, setGenerated] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await request('/api/talents/balance/brands'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Balance (Brand)'
    load()
  }, [load])

  function openDialog(row) {
    setGenerated('')
    setGenerating(row)
  }

  function handleSaved(brand) {
    setGenerated(brand)
    load()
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
    if (!rows) return <p className={styles.muted}>Loading balances…</p>
    if (rows.length === 0) {
      return (
        <p className={styles.muted}>
          No available balance. Amounts appear here once an invoice is generated in <Link className={styles.link} to="/app/revenue">Revenue</Link> or <Link className={styles.link} to="/app/fix-fees">Fix Fees</Link>.
        </p>
      )
    }
    return <TalentsBrandsTable rows={rows} onGenerate={openDialog} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Balance (Brand)</h2>
          {rows && (
            <p className={styles.muted}>{rows.length} {rows.length === 1 ? 'row' : 'rows'}</p>
          )}
        </div>
      </div>
      {generated && (
        <p className={styles.muted} role="status">
          Invoice for {generated} generated. It is now in <Link className={styles.link} to="/app/talents/requested">Requested</Link>.
        </p>
      )}
      {renderContent()}
      {generating && (
        <GenerateOurInvoiceDialog
          key={`${generating.brand_id}-${generating.currency}`}
          item={generating}
          subtitle={generating.brand}
          type="Talents 10%"
          path="/api/talents/invoices"
          body={{ brand_id: generating.brand_id, currency: generating.currency, amount: generating.amount }}
          onClose={() => setGenerating(null)}
          onSaved={() => handleSaved(generating.brand)}
        />
      )}
    </div>
  )
}
