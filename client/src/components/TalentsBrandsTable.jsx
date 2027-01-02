import { formatMoney } from '../lib/invoices.js'
import styles from './InvoicingTable.module.css'

export default function TalentsBrandsTable({ rows, onGenerate }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Brand</th>
            <th scope="col">Client TTL Revenue</th>
            <th scope="col">Talents $</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={`${row.brand_id}-${row.currency}`}>
              <td><span className={styles.truncate} title={row.brand}>{row.brand}</span></td>
              <td>{formatMoney(row.client_revenue, row.currency)}</td>
              <td>{formatMoney(row.amount, row.currency)}</td>
              <td>
                <button
                  className={styles.button}
                  type="button"
                  onClick={() => onGenerate(row)}
                  disabled={row.amount === 0}
                  aria-label={`Generate invoice for ${row.brand}, ${formatMoney(row.amount, row.currency)}`}
                >
                  Generate Invoice
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
