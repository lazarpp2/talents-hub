import { formatNumber } from '../lib/deals.js'
import styles from './ReportsTable.module.css'

const METRICS = [
  { key: 'clicks', label: 'Clicks' },
  { key: 'nrc', label: 'NRC' },
  { key: 'ftd', label: 'FTD' },
  { key: 'ftd_deposits', label: 'Deposits (FTD)' },
  { key: 'deposits', label: 'Deposits' },
  { key: 'withdrawals', label: 'Withdrawals' },
  { key: 'ngr', label: 'NGR' },
  { key: 'profit', label: 'Profit' },
]

// null is a dash, 0 is a real figure. No currency symbol: iGsuite does not say which one it is.
function Figure({ value }) {
  if (value === null) return <span className={styles.muted}>—</span>
  // "|| 0" turns -0 into 0, so that a tiny negative does not show as "-0".
  const rounded = Math.round(value * 100) / 100 || 0
  return <span className={rounded < 0 ? styles.negative : undefined}>{formatNumber(rounded)}</span>
}

// Ignores nulls, and is null only when every value is.
function total(rows, key) {
  const values = rows.map(row => row.metrics[key]).filter(value => value !== null)
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0)
}

function Figures({ row }) {
  if (row.status === 'counted') {
    const { streamer, username } = row.counted_in
    return (
      <td className={`${styles.note} ${styles.muted}`} colSpan={METRICS.length}>
        Counted in the row of {streamer} ({username}).
      </td>
    )
  }
  if (row.status === 'not_connected') {
    return (
      <td className={`${styles.note} ${styles.muted}`} colSpan={METRICS.length}>
        No API connection: this deal has no Base URL or API token.
      </td>
    )
  }
  if (row.status === 'error') {
    return <td className={`${styles.note} ${styles.failed}`} colSpan={METRICS.length}>{row.error}</td>
  }
  return METRICS.map(({ key }) => (
    <td key={key} className={styles.number}><Figure value={row.metrics[key]} /></td>
  ))
}

function Name({ value }) {
  if (value === null) return <span className={styles.muted}>—</span>
  return <span className={styles.truncate} title={value}>{value}</span>
}

export default function ReportsTable({ rows, split }) {
  const counted = rows.filter(row => row.status === 'ok')

  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Streamer</th>
            <th scope="col">Brand</th>
            {split && <th scope="col">Casino</th>}
            {METRICS.map(({ key, label }) => (
              <th key={key} className={styles.number} scope="col">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => {
            // A row with its own key has no single deal, and its streamer text already names usernames.
            const streamer = row.key ? row.streamer : `${row.streamer} (${row.username})`
            return (
              <tr key={row.key ?? `${row.deal_id}-${index}`}>
                <td><Name value={streamer} /></td>
                <td><Name value={row.brand} /></td>
                {split && <td><Name value={row.casino} /></td>}
                <Figures row={row} />
              </tr>
            )
          })}
        </tbody>
        {counted.length >= 2 && (
          <tfoot>
            <tr>
              <th scope="row" colSpan={split ? 3 : 2}>Total</th>
              {METRICS.map(({ key }) => (
                <td key={key} className={styles.number}><Figure value={total(counted, key)} /></td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}
