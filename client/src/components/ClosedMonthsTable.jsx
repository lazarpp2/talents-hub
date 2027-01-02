import { formatMoney } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTable.module.css'

function Amount({ value, currency }) {
  return <td className={value < 0 ? styles.negative : undefined}>{formatMoney(value, currency)}</td>
}

export default function ClosedMonthsTable({ months, showShare = false }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Closed Month</th>
            <th scope="col">Total Profit Generated</th>
            <th scope="col">Total Corrections</th>
            <th scope="col">Remaining Profit</th>
            {showShare && <th scope="col">Talents $</th>}
          </tr>
        </thead>
        <tbody>
          {months.map(row => (
            <tr key={`${row.month} ${row.currency}`}>
              <td>{formatMonth(row.month)}</td>
              <Amount value={row.profit} currency={row.currency} />
              <Amount value={row.corrections} currency={row.currency} />
              <Amount value={row.remaining} currency={row.currency} />
              {showShare && <Amount value={row.talents_share} currency={row.currency} />}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
