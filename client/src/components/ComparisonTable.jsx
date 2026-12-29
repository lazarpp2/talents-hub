import { useId } from 'react'
import { formatDayRange } from '../lib/periods.js'
import styles from './ComparisonTable.module.css'

const Dash = () => <span className={styles.muted}>—</span>

function Figure({ value, formatValue }) {
  if (value === null) return <Dash />
  return formatValue(value)
}

// The sign is always there, so the meaning does not depend on color alone.
function Difference({ value, formatValue }) {
  if (value === null) return <Dash />
  const text = formatValue(value)
  if (value > 0) return <span className={styles.up}>+{text}</span>
  return <span className={value < 0 ? styles.down : styles.muted}>{text}</span>
}

function Client({ row }) {
  const name = `${row.streamer} (${row.username})`
  return (
    <>
      <span className={styles.name} title={name}>{name}</span>
      {row.currency && <span className={styles.currency}>{row.currency}</span>}
      {row.left_out.length > 0 && (
        <span
          className={styles.leftOut}
          title={row.left_out.map(({ brand, reason }) => `${brand}: ${reason}`).join(' ')}
        >
          Not included: {row.left_out.map(({ brand }) => brand).join(', ')}
        </span>
      )}
    </>
  )
}

function PeriodHeader({ label, period }) {
  return (
    <th className={styles.number} scope="col">
      {label}
      <span className={styles.days}>{formatDayRange(period)}</span>
    </th>
  )
}

export default function ComparisonTable({ title, rows, thisMonth, lastMonth, formatValue }) {
  const titleId = useId()

  return (
    <div className={styles.card}>
      <h3 className={styles.title} id={titleId}>{title}</h3>
      {rows.length === 0 ? (
        <p className={styles.empty}>No clients with connected deals yet.</p>
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table} aria-labelledby={titleId}>
            <thead>
              <tr>
                <th scope="col">Client</th>
                <PeriodHeader label="This Month" period={thisMonth} />
                <PeriodHeader label="Last Month" period={lastMonth} />
                <th className={styles.number} scope="col">Difference</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(row => (
                <tr key={`${row.client_id}-${row.currency}`}>
                  <td><Client row={row} /></td>
                  <td className={styles.number}>
                    <Figure value={row.this_month} formatValue={formatValue} />
                  </td>
                  <td className={styles.number}>
                    <Figure value={row.last_month} formatValue={formatValue} />
                  </td>
                  <td className={styles.number}>
                    <Difference value={row.difference} formatValue={formatValue} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
