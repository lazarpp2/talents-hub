import { FaEye } from 'react-icons/fa6'
import { Link } from 'react-router-dom'
import { formatMoney } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTable.module.css'

export default function RevenueTable({ rows, onGenerate, onAccumulate, accumulating }) {
  function renderAction(row, type) {
    if (row.our_invoice) {
      const { id, number } = row.our_invoice
      return (
        <div className={styles.actions}>
          <span>{number}</span>
          <Link
            className={styles.iconButton}
            to={`/app/our-invoices/invoices/${id}`}
            aria-label={`View invoice ${number}`}
            title={`View invoice ${number}`}
          >
            <FaEye aria-hidden="true" />
          </Link>
        </div>
      )
    }
    return (
      <div className={styles.actions}>
        <button
          className={styles.button}
          type="button"
          onClick={() => onAccumulate(row)}
          disabled={row.amount <= 0 || accumulating}
          title={row.amount <= 0 ? 'Nothing to accumulate' : undefined}
          aria-label={`Accumulate ${row.streamer} and ${row.brand}, ${type}, ${formatMonth(row.month)}`}
        >
          Accumulate
        </button>
        <button
          className={styles.button}
          type="button"
          onClick={() => onGenerate(row)}
          disabled={row.amount <= 0 || accumulating}
          title={row.amount <= 0 ? 'Nothing to invoice' : undefined}
          aria-label={`Generate invoice for ${row.streamer} and ${row.brand}, ${type}, ${formatMonth(row.month)}`}
        >
          Generate Invoice +
        </button>
      </div>
    )
  }

  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Streamer</th>
            <th scope="col">Brand</th>
            <th scope="col">For Month</th>
            <th scope="col">Type</th>
            <th scope="col">Amount</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => {
            const type = row.source === 'fix_fee' ? 'Fix Fee' : 'Revenue'
            return (
              <tr key={`${row.source}-${row.source_id}`}>
                <td><span className={styles.truncate} title={row.streamer}>{row.streamer}</span></td>
                <td><span className={styles.truncate} title={row.brand}>{row.brand}</span></td>
                <td>{formatMonth(row.month)}</td>
                <td>{type}</td>
                <td className={row.amount < 0 ? styles.negative : undefined}>
                  {formatMoney(row.amount, row.currency)}
                </td>
                <td>{renderAction(row, type)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
