import { FaEye } from 'react-icons/fa6'
import { Link } from 'react-router-dom'
import { PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { formatDate, formatMoney } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import compactStyles from './DealTable.module.css'
import styles from './InvoicingTable.module.css'

const KIND_LABELS = { fix_fee: 'Fix Fee', revenue: 'Revenue' }
const RECEIVER_LABELS = { talents: 'Talents', streamer: 'Client' }

// The buttons a row gets depend on which handlers the tab passes. A received invoice has no Delete.
export default function PaymentsTable({ invoices, backTo, backLabel, onSend, onReceive, onEdit, onDelete }) {
  function renderButton(invoice, handler, label, description) {
    if (!handler) return null
    return (
      <button
        className={styles.button}
        type="button"
        onClick={() => handler(invoice)}
        aria-label={`${description} ${invoice.number}`}
      >
        {label}
      </button>
    )
  }

  return (
    <div className={styles.wrapper}>
      <table className={`${styles.table} ${compactStyles.compact}`}>
        <thead>
          <tr>
            <th scope="col">Invoice</th>
            <th scope="col">Date</th>
            <th scope="col">Brand</th>
            <th scope="col">Client</th>
            <th scope="col">Type</th>
            <th scope="col">For Month</th>
            <th scope="col">Receiver</th>
            <th scope="col">Payment Option</th>
            <th scope="col">Amount</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {invoices.map(invoice => (
            <tr key={invoice.id}>
              <td>
                <div className={styles.actions}>
                  <span>{invoice.number}</span>
                  <Link
                    className={styles.iconButton}
                    to={`/app/deal-invoices/${invoice.id}`}
                    state={{ backTo, backLabel }}
                    aria-label={`View invoice ${invoice.number}`}
                    title={`View invoice ${invoice.number}`}
                  >
                    <FaEye aria-hidden="true" />
                  </Link>
                </div>
              </td>
              <td>{formatDate(invoice.created_at)}</td>
              <td><span className={styles.truncate} title={invoice.brand}>{invoice.brand}</span></td>
              <td>
                {/* A Talents invoice of an accumulated total names its streamers and no client. */}
                <span className={styles.truncate} title={invoice.streamer}>{invoice.streamer}</span>
                {invoice.username !== null && (
                  <span className={`${styles.truncate} ${styles.muted}`} title={invoice.username}>{invoice.username}</span>
                )}
              </td>
              <td>
                {KIND_LABELS[invoice.kind]}
                {invoice.grouped && <span className={`${styles.truncate} ${styles.muted}`}>Accumulated</span>}
              </td>
              <td>{invoice.month ? formatMonth(invoice.month) : <span className={styles.muted}>—</span>}</td>
              <td>{RECEIVER_LABELS[invoice.receiver]}</td>
              <td>{labelFor(PAYMENT_TYPES, invoice.payment_type)}</td>
              <td>{formatMoney(invoice.amount, invoice.currency)}</td>
              <td>
                <div className={styles.actions}>
                  {renderButton(invoice, onSend, 'Sent', 'Mark as sent:')}
                  {renderButton(invoice, onReceive, 'Received', 'Mark as received:')}
                  {renderButton(invoice, onEdit, 'Edit', 'Edit invoice')}
                  {renderButton(invoice, onDelete, 'Delete', 'Delete invoice')}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
