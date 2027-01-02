import { formatMoney } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import compactStyles from './DealTable.module.css'
import styles from './InvoicingTable.module.css'

const RECEIVER_LABELS = { talents: 'Talents', streamer: 'Client' }

function Amount({ value, currency }) {
  return <td className={value < 0 ? styles.negative : undefined}>{formatMoney(value, currency)}</td>
}

// Nothing left: why, or null while the row has a balance.
function spentLabel(row) {
  if (row.amount <= 0) return 'Nothing to invoice'
  if (row.balance > 0) return null
  return row.accumulated > 0 ? 'Accumulated' : 'Fully invoiced'
}

export default function RevenueDealsTable({ rows, onGenerate, onAccumulate, accumulating }) {
  function renderActions(row) {
    const spent = spentLabel(row)
    if (spent) return <span className={styles.muted}>{spent}</span>
    const name = `${row.streamer} and ${row.brand}, ${formatMonth(row.month)}`

    return (
      <div className={compactStyles.actions}>
        <button
          className={styles.button}
          type="button"
          onClick={() => onGenerate(row)}
          disabled={accumulating}
          aria-label={`Generate invoice: ${name}`}
        >
          Generate Invoice
        </button>
        <button
          className={styles.button}
          type="button"
          onClick={() => onAccumulate(row)}
          disabled={accumulating}
          aria-label={`Accumulate: ${name}`}
        >
          Accumulate +
        </button>
      </div>
    )
  }

  return (
    <div className={styles.wrapper}>
      <table className={`${styles.table} ${compactStyles.compact}`}>
        <thead>
          <tr>
            <th scope="col">Streamer</th>
            <th scope="col">Month</th>
            <th scope="col">Brand</th>
            <th scope="col">Amount</th>
            <th scope="col">Talents $</th>
            <th scope="col">Receiver</th>
            <th scope="col">Balance</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.id}>
              <td>
                <span className={styles.truncate} title={row.streamer}>{row.streamer}</span>
                <span className={`${styles.truncate} ${styles.muted}`} title={row.username}>{row.username}</span>
              </td>
              <td>{formatMonth(row.month)}</td>
              <td><span className={styles.truncate} title={row.brand}>{row.brand}</span></td>
              <Amount value={row.amount} currency={row.currency} />
              <Amount value={row.talents_share} currency={row.currency} />
              <td>{RECEIVER_LABELS[row.receiver] ?? '—'}</td>
              <Amount value={row.balance} currency={row.currency} />
              <td>{renderActions(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
