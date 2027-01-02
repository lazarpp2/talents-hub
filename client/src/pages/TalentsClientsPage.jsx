import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import TalentsClientsTable from '../components/TalentsClientsTable.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

export default function TalentsClientsPage() {
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setRows(await request('/api/talents/balance/clients'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Balance (Clients)'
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
    if (!rows) return <p className={styles.muted}>Loading balances…</p>
    if (rows.length === 0) {
      return (
        <p className={styles.muted}>
          No available balance. Amounts appear here once an invoice is generated in <Link className={styles.link} to="/app/revenue">Revenue</Link> or <Link className={styles.link} to="/app/fix-fees">Fix Fees</Link>.
        </p>
      )
    }
    return <TalentsClientsTable rows={rows} />
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>Balance (Clients)</h2>
          {rows && (
            <p className={styles.muted}>{rows.length} {rows.length === 1 ? 'row' : 'rows'}</p>
          )}
        </div>
      </div>
      {renderContent()}
    </div>
  )
}
