import { formatMonth } from '../lib/periods.js'
import ProformaPage from './ProformaPage.jsx'

function describeOurInvoice(invoice) {
  if (invoice.source === 'client_fee') return `Client fee, ${formatMonth(invoice.month)}`
  if (invoice.source === 'month_closure' && invoice.revenue_recipient === 'talents') {
    return `Revenue, ${formatMonth(invoice.month)}`
  }
  const base = invoice.source === 'fix_fee' ? 'Fix Fee' : 'Revenue'
  return `Agency fee, 10% of ${base}, ${formatMonth(invoice.month)}`
}

// One of Talents' own invoices, billed to the brand or client, as a printable proforma.
export default function OurInvoicePage() {
  return (
    <ProformaPage
      apiPath="/api/our-invoices"
      backTo="/app/our-invoices/invoices"
      backLabel="Invoices"
      describe={describeOurInvoice}
    />
  )
}
