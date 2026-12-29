import { formatDate, formatMoney } from '../lib/invoices.js'
import styles from './InvoicingTable.module.css'

export default function FixFeesTable({ rows, showShare, onGenerate }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Streamer</th>
            <th scope="col">Creation Date</th>
            <th scope="col">Brand</th>
            <th scope="col">Fix Fee</th>
            {showShare && <th scope="col">Talents %</th>}
            <th scope="col">Balance</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.deal_id}>
              <td><span className={styles.truncate} title={row.streamer}>{row.streamer}</span></td>
              <td>{formatDate(row.created_at)}</td>
              <td><span className={styles.truncate} title={row.brand}>{row.brand}</span></td>
              <td>{formatMoney(row.fix_fee, row.currency)}</td>
              {showShare && <td>{formatMoney(row.talents_share, row.currency)}</td>}
              <td>{formatMoney(row.balance, row.currency)}</td>
              <td>
                <button
                  className={styles.button}
                  type="button"
                  onClick={() => onGenerate(row)}
                  disabled={row.balance === 0}
                  title={row.balance === 0 ? 'Fully invoiced' : undefined}
                  aria-label={`Generate invoice for ${row.streamer} and ${row.brand}`}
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
