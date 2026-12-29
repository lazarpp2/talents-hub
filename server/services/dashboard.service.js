import { getDb } from '../db/database.js'
import { listFixFees, toCents } from './invoices.service.js'
import { listClosures } from './monthClosures.service.js'
import { listAccumulated, listRevenue } from './ourInvoices.service.js'

// One total per currency, added in whole cents. A null currency goes last.
function totalsByCurrency(rows) {
  const cents = new Map()
  for (const { currency, amount } of rows) {
    cents.set(currency, (cents.get(currency) ?? 0) + toCents(amount))
  }
  return [...cents]
    .sort(([a], [b]) => (a === null) - (b === null) || String(a).localeCompare(String(b)))
    .map(([currency, total]) => ({ currency, amount: total / 100 }))
}

// Months are UTC, like created_at. Currencies cannot be added together, so revenue is a list.
export function getHighlights() {
  const count = sql => getDb().prepare(sql).pluck().get()
  const thisMonth = "created_at >= datetime('now', 'start of month')"

  return {
    clients: {
      active: count("SELECT COUNT(*) FROM clients WHERE status = 'client'"),
      new: count(`SELECT COUNT(*) FROM clients WHERE ${thisMonth}`),
    },
    brands: {
      active: count('SELECT COUNT(DISTINCT brand_id) FROM deals'),
      new: count(`SELECT COUNT(*) FROM brands WHERE ${thisMonth}`),
    },
    available_revenue: {
      clients: totalsByCurrency([
        ...listFixFees().map(row => ({ currency: row.currency, amount: row.fix_fee })),
        ...listClosures().for_invoice.map(row => ({ currency: row.currency, amount: row.amount })),
      ]),
      talents: totalsByCurrency([...listRevenue(), ...listAccumulated()]),
    },
  }
}
