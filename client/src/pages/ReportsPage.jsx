import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ReportFilters, { EMPTY_FILTERS } from '../components/ReportFilters.jsx'
import ReportsTable from '../components/ReportsTable.jsx'
import { request } from '../lib/api.js'
import { periodRange } from '../lib/periods.js'
import { splitPerCasino, unassignedRows } from '../lib/reports.js'
import styles from './ReportsPage.module.css'

// A date field reports half-typed years (0002, 0020) while one is typed. Those must not load.
const isComplete = ({ start, end }) => Boolean(start >= '2000-01-01' && end && start <= end)

export default function ReportsPage() {
  const [period, setPeriod] = useState('this_month')
  const [range, setRange] = useState(() => periodRange('this_month'))
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [split, setSplit] = useState(false)
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const { start, end } = range
  const complete = isComplete(range)

  useEffect(() => {
    document.title = 'Talents Hub — Reports'
  }, [])

  // Depends on the range object, so choosing a quick period again loads again.
  useEffect(() => {
    if (!isComplete(range)) return undefined
    let ignore = false
    setError('')
    setLoading(true)
    request(`/api/reports?start=${range.start}&end=${range.end}`)
      .then(data => {
        if (ignore) return
        setReport(data)
        setLoading(false)
      })
      .catch(err => {
        if (ignore) return
        setError(err.message)
        setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [range, attempt])

  // Custom keeps the current range in its two date fields.
  function handlePeriodChange(value) {
    setPeriod(value)
    if (value !== 'custom') setRange(periodRange(value))
  }

  function renderContent() {
    if (!complete) return <p className={styles.muted}>Choose a start and end date.</p>
    if (error && !loading) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={() => setAttempt(count => count + 1)}>
            Try again
          </button>
        </div>
      )
    }
    // The dates are compared too: the first render after a change still holds the old report.
    if (loading || report?.start !== start || report?.end !== end) {
      return <p className={styles.muted}>Loading figures from iGsuite…</p>
    }
    if (report.rows.length === 0) {
      return (
        <p className={styles.muted}>
          No deals yet. Start one with New Deal on the <Link className={styles.link} to="/app/clients">Clients page</Link>.
        </p>
      )
    }
    const rows = report.rows.filter(row =>
      (!filters.client_id || String(row.client_id) === filters.client_id) &&
      (!filters.brand_id || String(row.brand_id) === filters.brand_id))
    // An unassigned casino belongs to no brand, so the Brand filter hides them all.
    const unassigned = split && !filters.brand_id
      ? report.unassigned.filter(item =>
        !filters.client_id || item.clients.some(client => String(client.client_id) === filters.client_id))
      : []
    const listed = split ? [...splitPerCasino(rows), ...unassignedRows(unassigned)] : rows
    if (listed.length === 0) return <p className={styles.muted}>No deals match these filters.</p>
    return <ReportsTable rows={listed} split={split} />
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Reports</h1>
      <ReportFilters
        rows={report?.rows ?? null}
        period={period}
        range={range}
        filters={filters}
        split={split}
        onPeriodChange={handlePeriodChange}
        onRangeChange={setRange}
        onFiltersChange={setFilters}
        onSplitChange={setSplit}
      />
      {renderContent()}
    </div>
  )
}
