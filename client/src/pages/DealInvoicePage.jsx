import { formatMonth } from '../lib/periods.js'
import ProformaPage from './ProformaPage.jsx'

function describeDealInvoice(invoice) {
  if (invoice.kind === 'fix_fee') return 'Fix Fee'
  if (invoice.kind === 'revenue' && invoice.month) return `Services, ${formatMonth(invoice.month)}`
  return 'Services'
}

// A proforma of the new Revenue and Fix Fees flow. The link's state says which tab to go back to.
export default function DealInvoicePage() {
  return (
    <ProformaPage
      apiPath="/api/deal-invoices"
      backTo="/app/fix-fees/new-deals"
      backLabel="New Deals"
      describe={describeDealInvoice}
    />
  )
}
