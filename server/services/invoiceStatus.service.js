import { getDb } from '../db/database.js'

// The moves an invoice can make, one step at a time, as [from, to].
const MOVES = [
  ['generated', 'sent'],
  ['sent', 'received'],
  ['received', 'sent'],
  ['sent', 'generated'],
]

// `table` is 'invoices', 'our_invoices' or 'deal_invoices', always a literal from our own code, never from a request,
// so it is safe to put in the SQL. `body.from` is the status the user saw. This runs synchronously,
// so two requests cannot interleave: put no await in it.
export function changeInvoiceStatus(table, id, body) {
  const { from, to } = body ?? {}
  if (!MOVES.some(move => move[0] === from && move[1] === to)) {
    return { error: 'Choose where to move this invoice', status: 400 }
  }
  const row = getDb().prepare(`SELECT status FROM ${table} WHERE id = ?`).get(id)
  if (!row) return { error: 'Invoice not found', status: 404 }
  if (row.status !== from) {
    return { error: 'This invoice has already been moved. Refresh the page.', status: 409 }
  }
  getDb().prepare(`UPDATE ${table} SET status = ? WHERE id = ?`).run(to, id)
  return {}
}
