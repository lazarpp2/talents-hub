import { formatDate, formatMoney } from '../lib/invoices.js'
import compactStyles from './DealTable.module.css'
import styles from './InvoicingTable.module.css'

export default function DealAccumulatedTable({ rows, rowKey, amountLabel, onGenerate }) {
  return (
    <div className={styles.wrapper}>
      <table className={`${styles.table} ${compactStyles.compact}`}>
        <thead>
          <tr>
            <th scope="col">Brand</th>
            <th scope="col">Creation Date</th>
            <th scope="col">{amountLabel}</th>
            <th scope="col">Talents $</th>
            <th scope="col">Receiver</th>
            <th scope="col">Balance</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const client = row.receiver === 'streamer' ? `${row.streamer} (${row.username})` : null
            return (
              <tr key={rowKey(row)}>
                <td><span className={styles.truncate} title={row.brand}>{row.brand}</span></td>
                <td>{formatDate(row.created_at)}</td>
                <td>{formatMoney(row.amount, row.currency)}</td>
                <td>{formatMoney(row.talents_share, row.currency)}</td>
                <td>
                  {client === null ? 'Talents' : (
                    <>
                      Client
                      <span className={`${styles.truncate} ${styles.muted}`} title={client}>{client}</span>
                    </>
                  )}
                </td>
                <td>{formatMoney(row.balance, row.currency)}</td>
                <td>
                  <button
                    className={styles.button}
                    type="button"
                    onClick={() => onGenerate(row)}
                    aria-label={`Generate invoice for ${row.brand}, ${client ?? 'Talents'}, ${formatMoney(row.balance, row.currency)}`}
                  >
                    Generate Invoice
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
