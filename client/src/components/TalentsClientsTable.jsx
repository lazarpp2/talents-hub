import { formatMoney } from '../lib/invoices.js'
import styles from './InvoicingTable.module.css'

const KIND_LABELS = { fix_fee: 'Fix Fee', revenue: 'Revenue' }

export default function TalentsClientsTable({ rows }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Client</th>
            <th scope="col">Type</th>
            <th scope="col">Talents $</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={`${row.client_id}-${row.kind}-${row.currency}`}>
              <td>
                <span className={styles.truncate} title={row.streamer}>{row.streamer}</span>
                <span className={`${styles.truncate} ${styles.muted}`} title={row.username}>{row.username}</span>
              </td>
              <td>{KIND_LABELS[row.kind]}</td>
              <td>{formatMoney(row.talents_share, row.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
