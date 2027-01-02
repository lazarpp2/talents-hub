// Talents $$$: Talents' 10% of the new flow's invoices. An amount counts once it is invoiced: every
// deal_invoices row, whatever its status, kind or receiver, and Talents' share is 10% even when it
// takes the whole revenue. The available balance is the rows with no talents_invoice_id. One Talents
// invoice covers a brand's whole balance in one currency: requested, then paid, which is final.
// Return to Balance deletes a requested one. Money is added and compared in whole cents. Validation
// and insert run synchronously: put no await between them.
import { getDb } from '../db/database.js'
import { missingBrandFields, ownShare, toCents } from './invoices.service.js'
import { checkInvoiceDetails } from './ourInvoices.service.js'

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

// A grouped invoice received by Talents and the accumulations behind it share this key.
const groupKey = ({ settled_by, kind, brand_id, currency }) =>
  JSON.stringify(settled_by !== null ? ['settled', settled_by] : ['open', kind, brand_id, currency])

// The uncovered deal invoices split by client, in invoice order. A grouped Talents invoice names no
// client: it uses up the next cents of its group's accumulations, oldest first, from where the
// invoice before it stopped. Covered invoices take part in that walk, so the later ones still name
// the right clients.
function uncoveredSlices() {
  const db = getDb()
  const groups = new Map()
  const accumulations = db
    .prepare(
      `SELECT kind, brand_id, client_id, currency, amount, settled_by
       FROM deal_accumulations WHERE receiver = 'talents' ORDER BY id`,
    )
    .all()
  for (const row of accumulations) {
    const key = groupKey(row)
    if (!groups.has(key)) groups.set(key, { items: [], next: 0, used: 0 })
    groups.get(key).items.push({ client_id: row.client_id, cents: toCents(row.amount) })
  }

  const slices = []
  const invoices = db.prepare('SELECT * FROM deal_invoices ORDER BY id').all()
  for (const invoice of invoices) {
    const { talents_invoice_id, client_id, kind, brand_id, currency } = invoice
    const add = (clientId, cents) =>
      slices.push({
        talents_invoice_id,
        client_id: clientId,
        kind,
        brand_id,
        currency,
        cents,
      })
    let cents = toCents(invoice.amount)
    if (client_id !== null) {
      add(client_id, cents)
      continue
    }
    const group = groups.get(groupKey(invoice))
    while (cents > 0 && group.next < group.items.length) {
      const item = group.items[group.next]
      const taken = Math.min(cents, item.cents - group.used)
      add(item.client_id, taken)
      cents -= taken
      group.used += taken
      if (group.used === item.cents) {
        group.next += 1
        group.used = 0
      }
    }
    // Cents left without an accumulation, so a slice total always equals its invoice's amount.
    if (cents > 0) add(group.items.at(-1).client_id, cents)
  }

  return slices.filter(slice => slice.talents_invoice_id === null)
}

// The client's names are the current ones.
export function listClientBalances() {
  const getClientNames = getDb().prepare('SELECT username, streamer FROM clients WHERE id = ?')
  const totals = new Map()
  for (const { client_id, kind, currency, cents } of uncoveredSlices()) {
    const key = JSON.stringify([client_id, kind, currency])
    const total = totals.get(key) ?? { client_id, kind, currency, cents: 0 }
    total.cents += cents
    totals.set(key, total)
  }

  return [...totals.values()]
    .map(({ client_id, kind, currency, cents }) => {
      const { username, streamer } = getClientNames.get(client_id)
      return {
        client_id,
        username,
        streamer,
        kind,
        currency,
        client_revenue: cents / 100,
        talents_share: ownShare(cents),
      }
    })
    .sort(
      (a, b) =>
        compare(a.streamer.toLowerCase(), b.streamer.toLowerCase()) ||
        compare(a.kind, b.kind) ||
        compare(a.currency, b.currency),
    )
}

// The uncovered deal invoices totalled per brand and currency, with the brand's current fields.
function brandTotals() {
  const rows = getDb()
    .prepare(
      `SELECT deal_invoices.brand_id, deal_invoices.currency, deal_invoices.amount, brands.brand,
              brands.company_name, brands.company_address, brands.tax_id
       FROM deal_invoices
       JOIN brands ON brands.id = deal_invoices.brand_id
       WHERE deal_invoices.talents_invoice_id IS NULL`,
    )
    .all()

  const totals = new Map()
  for (const { amount, ...row } of rows) {
    const key = JSON.stringify([row.brand_id, row.currency])
    const total = totals.get(key) ?? { ...row, cents: 0 }
    total.cents += toCents(amount)
    totals.set(key, total)
  }
  return [...totals.values()]
}

export function listBrandBalances() {
  return brandTotals()
    .sort(
      (a, b) =>
        compare(a.brand.toLowerCase(), b.brand.toLowerCase()) || compare(a.currency, b.currency),
    )
    .map(total => ({
      brand_id: total.brand_id,
      brand: total.brand,
      currency: total.currency,
      client_revenue: total.cents / 100,
      amount: ownShare(total.cents),
      missing_brand_fields: missingBrandFields(total),
    }))
}

const getRow = id => getDb().prepare('SELECT * FROM talents_invoices WHERE id = ?').get(id)

// The payment details are left out on purpose: only getTalentsInvoice adds them.
export function toPublicTalentsInvoice(row) {
  if (!row) return null
  return {
    id: row.id,
    number: `TR-${String(row.id).padStart(5, '0')}`,
    brand_id: row.brand_id,
    brand: row.brand,
    streamer: row.streamer,
    status: row.status,
    payment_type: row.payment_type,
    client_revenue: row.client_revenue,
    amount: row.amount,
    currency: row.currency,
    created_at: row.created_at,
  }
}

export function listTalentsInvoices() {
  return getDb()
    .prepare('SELECT * FROM talents_invoices ORDER BY id DESC')
    .all()
    .map(toPublicTalentsInvoice)
}

export function getTalentsInvoice(id) {
  const row = getRow(id)
  if (!row) return null
  return {
    ...toPublicTalentsInvoice(row),
    company_name: row.company_name,
    company_address: row.company_address,
    tax_id: row.tax_id,
    payment_details: JSON.parse(row.payment_details),
  }
}

// The body's amount only confirms what the user saw: the stored amount is always the server's.
// Stops at the first problem.
export function validateTalentsInvoice(body) {
  const { brand_id, currency, amount, payment_type } = body ?? {}

  if (!Number.isSafeInteger(brand_id) || typeof currency !== 'string') {
    return { error: 'Choose a brand', status: 400 }
  }
  const total = brandTotals().find(row => row.brand_id === brand_id && row.currency === currency)
  if (!total) return { error: 'This brand has no available balance', status: 404 }
  const share = ownShare(total.cents)
  if (typeof amount !== 'number' || toCents(amount) !== toCents(share)) {
    return { error: 'The available balance has changed. Refresh the page.', status: 409 }
  }
  if (share <= 0) return { error: 'This brand has no amount to invoice', status: 400 }
  const details = checkInvoiceDetails(total, payment_type)
  if (details.error) return details

  const getStreamer = getDb().prepare('SELECT streamer FROM clients WHERE id = ?').pluck()
  const streamers = uncoveredSlices()
    .filter(slice => slice.brand_id === brand_id && slice.currency === currency)
    .map(slice => getStreamer.get(slice.client_id))

  return {
    value: {
      brand_id,
      streamer: [...new Set(streamers)].join(', '),
      brand: total.brand,
      company_name: total.company_name,
      company_address: total.company_address,
      tax_id: total.tax_id,
      ...details,
      client_revenue: total.cents / 100,
      amount: share,
      currency,
    },
  }
}

// Takes the value validateTalentsInvoice returned, never a raw request body. Put no await between
// validation and this call, or the same rows could be invoiced twice.
export function createTalentsInvoice(value) {
  const db = getDb()
  return db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO talents_invoices (
           brand_id, streamer, brand, company_name, company_address, tax_id, payment_type,
           payment_details, client_revenue, amount, currency
         ) VALUES (
           @brand_id, @streamer, @brand, @company_name, @company_address, @tax_id, @payment_type,
           @payment_details, @client_revenue, @amount, @currency
         )`,
      )
      .run(value)
    db.prepare(
      `UPDATE deal_invoices SET talents_invoice_id = ?
       WHERE talents_invoice_id IS NULL AND brand_id = ? AND currency = ?`,
    ).run(info.lastInsertRowid, value.brand_id, value.currency)
    return toPublicTalentsInvoice(getRow(info.lastInsertRowid))
  })()
}

// The moves a Talents invoice can make, as [from, to]. 'balance' is never stored: it deletes the
// invoice and frees the deal invoices it covered.
const MOVES = [
  ['requested', 'paid'],
  ['requested', 'balance'],
]

// body.from is the status the user saw. This runs synchronously: put no await in it.
export function moveTalentsInvoice(id, body) {
  const { from, to } = body ?? {}
  if (!MOVES.some(move => move[0] === from && move[1] === to)) {
    return { error: 'Choose where to move this invoice', status: 400 }
  }
  const db = getDb()
  const row = getRow(id)
  if (!row) return { error: 'Invoice not found', status: 404 }
  if (row.status !== from) {
    return { error: 'This invoice has already been moved. Refresh the page.', status: 409 }
  }
  if (to === 'paid') {
    db.prepare('UPDATE talents_invoices SET status = ? WHERE id = ?').run(to, id)
    return {}
  }
  // The deal invoices first, because of their foreign key.
  db.transaction(() => {
    db.prepare(
      'UPDATE deal_invoices SET talents_invoice_id = NULL WHERE talents_invoice_id = ?',
    ).run(id)
    db.prepare('DELETE FROM talents_invoices WHERE id = ?').run(id)
  })()
  return {}
}
