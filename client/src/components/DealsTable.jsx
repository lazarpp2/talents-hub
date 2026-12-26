import { FaEye, FaTrash } from 'react-icons/fa6'
import { formatNumber, formatPercent } from '../lib/deals.js'
import CountryFlag from './CountryFlag.jsx'
import styles from './DealsTable.module.css'

// 0 is a real term, so only null shows as a dash.
function Term({ children }) {
  return children ?? <span className={styles.muted}>—</span>
}

export default function DealsTable({ deals, onView, onDelete }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Username</th>
            <th scope="col">Streamer</th>
            <th scope="col">Main GEO</th>
            <th scope="col">Brand</th>
            <th scope="col">CPA</th>
            <th scope="col">RS%</th>
            <th scope="col">Fix Fee</th>
            <th scope="col">Committed Streams</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {deals.map(deal => (
            <tr key={deal.id}>
              <td><span className={styles.truncate} title={deal.username}>{deal.username}</span></td>
              <td><span className={styles.truncate} title={deal.streamer}>{deal.streamer}</span></td>
              <td><CountryFlag code={deal.main_geo} /></td>
              <td><span className={styles.truncate} title={deal.brand}>{deal.brand}</span></td>
              <td><Term>{formatNumber(deal.cpa)}</Term></td>
              <td><Term>{formatPercent(deal.rs_percent)}</Term></td>
              <td><Term>{formatNumber(deal.fix_fee)}</Term></td>
              <td><Term>{formatNumber(deal.streams_committed)}</Term></td>
              <td>
                <div className={styles.actions}>
                  <button
                    className={styles.iconButton}
                    type="button"
                    onClick={() => onView(deal)}
                    aria-label={`View or edit deal: ${deal.username} and ${deal.brand}`}
                    title={`View or edit deal: ${deal.username} and ${deal.brand}`}
                  >
                    <FaEye aria-hidden="true" />
                  </button>
                  <button
                    className={styles.iconButton}
                    type="button"
                    onClick={() => onDelete(deal)}
                    aria-label={`Delete deal: ${deal.username} and ${deal.brand}`}
                    title={`Delete deal: ${deal.username} and ${deal.brand}`}
                  >
                    <FaTrash aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
