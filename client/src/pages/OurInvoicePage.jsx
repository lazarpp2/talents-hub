import { formatMonth } from '../lib/periods.js'
import ProformaPage from './ProformaPage.jsx'

function describeOurInvoice(invoice) {
  const base = invoice.source === 'fix_fee' ? 'Fix Fee' : 'Revenue'
  return `Agency fee, 10% of ${base}, ${formatMonth(invoice.month)}`
}

// One of Talents' own invoices, billed to the brand, as a printable proforma.
export default function OurInvoicePage() {
  return (
    <ProformaPage
      apiPath="/api/our-invoices"
      backTo="/app/our-invoices/revenue"
      backLabel="Revenue"
      describe={describeOurInvoice}
    />
  )
}
