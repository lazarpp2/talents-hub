import { request } from './api.js'

export const REVENUE_TYPES = {
  fix_fee: 'Fix Fee',
  client_fee: 'Client Fee',
  month_closure: 'Revenue',
  accumulated: 'Revenue',
}

// Newest first. created_at sorts as text, and number is unique across both kinds.
function newestFirst(a, b) {
  return b.created_at.localeCompare(a.created_at) || b.number.localeCompare(a.number)
}

// One section's invoices with that status. Our Invoices also lists the PF-
// invoices with section 'our', which AFF Invoicing leaves out.
export async function loadInvoices(ours, status) {
  let invoices
  if (ours) {
    const [own, proformas] = await Promise.all([request('/api/our-invoices'), request('/api/invoices')])
    const fixFees = proformas.filter(invoice => invoice.section === 'our')
    invoices = [...own, ...fixFees].sort(newestFirst)
  } else {
    const all = await request('/api/invoices')
    invoices = all.filter(invoice => invoice.section !== 'our')
  }
  return invoices.filter(invoice => invoice.status === status)
}

const STATUS_APIS = {
  PF: '/api/invoices',
  TH: '/api/our-invoices',
  IN: '/api/deal-invoices',
  TR: '/api/talents/invoices',
}

// Invoices of different kinds can share an id, so the number says which route to use.
export function statusPath(invoice) {
  return `${STATUS_APIS[invoice.number.slice(0, 2)]}/${invoice.id}/status`
}

export function formatMoney(value, currency) {
  const amount = value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return currency === null ? amount : `${amount} ${currency}`
}

// The server's dates are UTC as 'YYYY-MM-DD HH:MM:SS'; this gives the local day.
export function formatDate(value) {
  return new Date(`${value.replace(' ', 'T')}Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
