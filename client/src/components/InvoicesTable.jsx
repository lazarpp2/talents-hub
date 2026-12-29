import { FaEye } from 'react-icons/fa6'
import { Link } from 'react-router-dom'
import { PAYMENT_RECIPIENTS, PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { formatDate } from '../lib/invoices.js'
import styles from './InvoicingTable.module.css'

export default function InvoicesTable({ invoices, onDelete, onSend }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Streamer</th>
            <th scope="col">Brand</th>
            <th scope="col">Receiver</th>
            <th scope="col">Invoice Date</th>
            <th scope="col">Payment Type</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {invoices.map(invoice => (
            <tr key={invoice.id}>
              <td><span className={styles.truncate} title={invoice.streamer}>{invoice.streamer}</span></td>
              <td>
                {invoice.brand === null
                  ? <span className={styles.muted}>—</span>
                  : <span className={styles.truncate} title={invoice.brand}>{invoice.brand}</span>}
              </td>
              <td>{labelFor(PAYMENT_RECIPIENTS, invoice.receiver)}</td>
              <td>{formatDate(invoice.created_at)}</td>
              <td>{labelFor(PAYMENT_TYPES, invoice.payment_type)}</td>
              <td>
                <div className={styles.actions}>
                  <Link
                    className={styles.iconButton}
                    to={`/app/invoicing/invoices/${invoice.id}`}
                    aria-label={`View proforma ${invoice.number}`}
                    title={`View proforma ${invoice.number}`}
                  >
                    <FaEye aria-hidden="true" />
                  </Link>
                  <button
                    className={styles.button}
                    type="button"
                    onClick={() => onSend(invoice)}
                    aria-label={`Mark proforma ${invoice.number} as sent`}
                  >
                    Sent
                  </button>
                  <button
                    className={styles.button}
                    type="button"
                    onClick={() => onDelete(invoice)}
                    aria-label={`Delete proforma ${invoice.number}`}
                  >
                    Delete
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
