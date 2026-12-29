import { useEffect, useState } from 'react'
import { request } from '../lib/api.js'
import { formatNumber } from '../lib/deals.js'
import { formatMoney } from '../lib/invoices.js'
import ComparisonTable from './ComparisonTable.jsx'
import styles from './MonthlyComparison.module.css'

export default function MonthlyComparison() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Set on unmount and on a new attempt, so a late answer is dropped.
    let ignore = false
    async function load() {
      setError('')
      try {
        const loaded = await request('/api/dashboard/comparison')
        if (!ignore) setData(loaded)
      } catch (err) {
        if (!ignore) setError(err.message)
      }
    }
    load()
    return () => {
      ignore = true
    }
  }, [attempt])

  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </button>
        </div>
      )
    }
    if (!data) return <p className={styles.muted}>Loading figures from iGsuite…</p>

    const { this_month: thisMonth, last_month: lastMonth, not_connected: notConnected } = data
    return (
      <>
        <div className={styles.grid}>
          <ComparisonTable
            title="FTD Comparison"
            rows={data.ftd}
            thisMonth={thisMonth}
            lastMonth={lastMonth}
            formatValue={value => formatNumber(value)}
          />
          <ComparisonTable
            title="Deposits Comparison"
            rows={data.deposits}
            thisMonth={thisMonth}
            lastMonth={lastMonth}
            formatValue={value => formatMoney(value, null)}
          />
        </div>
        {notConnected > 0 && (
          <p className={styles.muted}>
            {notConnected === 1
              ? '1 deal without an API connection is not included.'
              : `${notConnected} deals without an API connection are not included.`}
          </p>
        )}
      </>
    )
  }

  return (
    <section className={styles.section} aria-labelledby="comparison-title">
      <h2 className={styles.heading} id="comparison-title">Monthly Comparison</h2>
      {renderContent()}
    </section>
  )
}
