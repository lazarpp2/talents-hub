import { formatMoney } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTable.module.css'

export default function ForInvoiceTable({ rows, onGenerate }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Streamer</th>
            <th scope="col">Brand</th>
            <th scope="col">Closed Month</th>
            <th scope="col">Amount</th>
            <th scope="col">Balance</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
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
              <td className={row.balance < 0 ? styles.negative : undefined}>
                {formatMoney(row.balance, row.currency)}
              </td>
              <td>
                <button
                  className={styles.button}
                  type="button"
                  onClick={() => onGenerate(row)}
                  disabled={row.balance <= 0}
                  title={
                    row.balance <= 0
                      ? row.amount <= 0 ? 'Nothing to invoice' : 'Fully invoiced'
                      : undefined
                  }
                  aria-label={`Generate invoice for ${row.streamer} and ${row.brand}, ${formatMonth(row.month)}`}
                >
                  Generate Invoice +
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
