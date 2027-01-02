import { FaEye } from 'react-icons/fa6'
import { Link } from 'react-router-dom'
import { formatDate, formatMoney } from '../lib/invoices.js'
import styles from './InvoicingTable.module.css'

// The Actions column shows only on a tab that passes a handler: a paid invoice is final.
export default function TalentsInvoicesTable({ invoices, backTo, backLabel, onPaid, onReturn }) {
  const hasActions = Boolean(onPaid || onReturn)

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
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Brand</th>
            <th scope="col">Date of Request</th>
            <th scope="col">Talents $</th>
            {hasActions && <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>}
          </tr>
        </thead>
        <tbody>
          {invoices.map(invoice => (
            <tr key={invoice.id}>
              <td>
                <div className={styles.actions}>
                  <span className={styles.truncate} title={invoice.brand}>{invoice.brand}</span>
                  <Link
                    className={styles.iconButton}
                    to={`/app/talents/invoices/${invoice.id}`}
                    state={{ backTo, backLabel }}
                    aria-label={`View invoice ${invoice.number}`}
                    title={`View invoice ${invoice.number}`}
                  >
                    <FaEye aria-hidden="true" />
                  </Link>
                </div>
              </td>
              <td>{formatDate(invoice.created_at)}</td>
              <td>{formatMoney(invoice.amount, invoice.currency)}</td>
              {hasActions && (
                <td>
                  <div className={styles.actions}>
                    {renderButton(invoice, onPaid, 'Paid', 'Mark as paid:')}
                    {renderButton(invoice, onReturn, 'Return to Balance', 'Return to Balance:')}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
