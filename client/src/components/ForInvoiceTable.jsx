import { formatMoney } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTable.module.css'

export default function ForInvoiceTable({ rows }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Streamer</th>
            <th scope="col">Brand</th>
            <th scope="col">Closed Month</th>
            <th scope="col">Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.id}>
              <td><span className={styles.truncate} title={row.streamer}>{row.streamer}</span></td>
              <td><span className={styles.truncate} title={row.brand}>{row.brand}</span></td>
              <td>{formatMonth(row.month)}</td>
              <td className={row.amount < 0 ? styles.negative : undefined}>
                {formatMoney(row.amount, row.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
