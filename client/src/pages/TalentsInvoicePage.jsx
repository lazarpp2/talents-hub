import ProformaPage from './ProformaPage.jsx'

function describeTalentsInvoice() {
  return 'Agency fee, 10% of Fix Fees and Revenue'
}

// One of the Talents $$$ invoices. The link's state says which tab to go back to.
export default function TalentsInvoicePage() {
  return (
    <ProformaPage
      apiPath="/api/talents/invoices"
      backTo="/app/talents/requested"
      backLabel="Requested"
      describe={describeTalentsInvoice}
    />
  )
}
