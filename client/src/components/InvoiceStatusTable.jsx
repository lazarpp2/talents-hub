import { FaEye } from 'react-icons/fa6'
import { Link } from 'react-router-dom'
import { PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { REVENUE_TYPES } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTable.module.css'

// Where an invoice opens. In Our Invoices a PF- is a Fix Fee proforma.
function invoicePath(invoice, ours) {
  if (!ours) return `/app/invoicing/invoices/${invoice.id}`
  const page = invoice.number.startsWith('PF-') ? 'fix-fee-invoices' : 'invoices'
  return `/app/our-invoices/${page}/${invoice.id}`
}

export default function InvoiceStatusTable({ invoices, ours, backTo, backLabel, onReceive, onEdit }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Brand / Client</th>
            <th scope="col">Type</th>
            <th scope="col">Payment Option</th>
            <th scope="col">For Month</th>
            <th scope="col">Revenue Type</th>
            <th scope="col">Invoice</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {invoices.map(invoice => {
            // A client's own invoice has no brand; its streamer is the client.
            const name = invoice.brand ?? invoice.streamer
            return (
              <tr key={invoice.number}>
                <td><span className={styles.truncate} title={name}>{name}</span></td>
                <td>{invoice.source === 'client_fee' ? 'Talents' : 'Brand'}</td>
                <td>{labelFor(PAYMENT_TYPES, invoice.payment_type)}</td>
                <td>{formatMonth(invoice.month ?? invoice.created_at.slice(0, 7))}</td>
                <td>{REVENUE_TYPES[invoice.source]}</td>
                <td>
                  <div className={styles.actions}>
                    <span>{invoice.number}</span>
                    <Link
                      className={styles.iconButton}
                      to={invoicePath(invoice, ours)}
                      state={{ backTo, backLabel }}
                      aria-label={`View invoice ${invoice.number}`}
                      title={`View invoice ${invoice.number}`}
                    >
                      <FaEye aria-hidden="true" />
                    </Link>
                  </div>
                </td>
                <td>
                  <div className={styles.actions}>
                    {onReceive && (
                      <button
                        className={styles.button}
                        type="button"
                        onClick={() => onReceive(invoice)}
                        aria-label={`Mark invoice ${invoice.number} as received`}
                      >
                        Received
                      </button>
                    )}
                    <button
                      className={styles.button}
                      type="button"
                      onClick={() => onEdit(invoice)}
                      aria-label={`Edit invoice ${invoice.number}`}
                    >
                      Edit
                    </button>
                  </div>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
