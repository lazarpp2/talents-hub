import { formatDate, formatMoney } from '../lib/invoices.js'
import compactStyles from './DealTable.module.css'
import styles from './InvoicingTable.module.css'

const RECEIVER_LABELS = { talents: 'Talents', streamer: 'Client' }

export default function NewDealsTable({ rows, onGenerate, onAccumulate, accumulating }) {
  function renderActions(row) {
    // Nothing left: one label says why, in place of both buttons.
    if (row.balance <= 0) {
      return <span className={styles.muted}>{row.accumulated > 0 ? 'Accumulated' : 'Fully invoiced'}</span>
    }
    const missing = [
      !row.receiver && 'who receives the payment on the deal',
      !row.currency && `a currency on ${row.brand}`,
    ].filter(Boolean)
    const name = `${row.streamer} and ${row.brand}`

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
          disabled={missing.length > 0 || accumulating}
          title={missing.length > 0 ? `First set ${missing.join(' and ')}` : undefined}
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
            <th scope="col">Creation Date</th>
            <th scope="col">Brand</th>
            <th scope="col">Fix Fee</th>
            <th scope="col">Talents $</th>
            <th scope="col">Receiver</th>
            <th scope="col">Balance</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.deal_id}>
              <td>
                <span className={styles.truncate} title={row.streamer}>{row.streamer}</span>
                <span className={`${styles.truncate} ${styles.muted}`} title={row.username}>{row.username}</span>
              </td>
              <td>{formatDate(row.created_at)}</td>
              <td><span className={styles.truncate} title={row.brand}>{row.brand}</span></td>
              <td>{formatMoney(row.fix_fee, row.currency)}</td>
              <td>{formatMoney(row.talents_share, row.currency)}</td>
              <td>{RECEIVER_LABELS[row.receiver] ?? '—'}</td>
              <td className={row.balance < 0 ? styles.negative : undefined}>
                {formatMoney(row.balance, row.currency)}
              </td>
              <td>{renderActions(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
