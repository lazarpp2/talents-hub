import { FaEye } from 'react-icons/fa6'
import { Link } from 'react-router-dom'
import { PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import { REVENUE_TYPES } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './InvoicingTable.module.css'

export default function OurInvoicesTable({ invoices, onDelete, onSend }) {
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
          </tr>
        </thead>
        <tbody>
          {invoices.map(invoice => {
            // A client's own invoice has no brand; its streamer is the client.
            const name = invoice.brand ?? invoice.streamer
            // A Fix Fee proforma (PF-): it has no month, and can be deleted.
            const proforma = invoice.section === 'our'
            const page = proforma ? 'fix-fee-invoices' : 'invoices'
            return (
              <tr key={invoice.number}>
                <td><span className={styles.truncate} title={name}>{name}</span></td>
                <td>{invoice.source === 'client_fee' ? 'Client' : 'Brand'}</td>
                <td>{labelFor(PAYMENT_TYPES, invoice.payment_type)}</td>
                <td>{formatMonth(invoice.month ?? invoice.created_at.slice(0, 7))}</td>
                <td>{REVENUE_TYPES[invoice.source]}</td>
                <td>
                  <div className={styles.actions}>
                    <span>{invoice.number}</span>
                    <Link
                      className={styles.iconButton}
                      to={`/app/our-invoices/${page}/${invoice.id}`}
                      aria-label={`View invoice ${invoice.number}`}
                      title={`View invoice ${invoice.number}`}
                    >
                      <FaEye aria-hidden="true" />
                    </Link>
                    <button
                      className={styles.button}
                      type="button"
                      onClick={() => onSend(invoice)}
                      aria-label={`Mark invoice ${invoice.number} as sent`}
                    >
                      Sent
                    </button>
                    {proforma && (
                      <button
                        className={styles.button}
                        type="button"
                        onClick={() => onDelete(invoice)}
                        aria-label={`Delete invoice ${invoice.number}`}
                      >
                        Delete
                      </button>
                    )}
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
