import { getDb } from '../db/database.js'
import { CLIENT_FEE_CURRENCIES, PAYMENT_TYPES } from '../../shared/clientOptions.js'
import { getClient } from './clients.service.js'
import { isAmount } from './deals.service.js'
import { changeInvoiceStatus } from './invoiceStatus.service.js'
import {
  listTalentsPaymentMethods,
  missingBrandFields,
  ownShare,
  pickFields,
  toCents,
} from './invoices.service.js'

// The two readers give rows of the same shape. The streamer, brand, currency and month belong to the
// source row; the company fields are the brand's current ones. An id narrows the result to one row.
// amount, in currency units, is what Talents can invoice: 10% of the source's figure, or all of a
// closed month whose revenue Talents takes. It is decided only here.
// Fix fee invoices in the 'our' section are not revenue: only those with a NULL section are read.
function readFixFeeRows(id) {
  const statement = getDb().prepare(
    `SELECT invoices.id, invoices.created_at, invoices.streamer, invoices.brand, invoices.currency,
            invoices.amount, deals.brand_id, brands.company_name, brands.company_address, brands.tax_id
     FROM invoices
     JOIN deals ON deals.id = invoices.deal_id
     JOIN brands ON brands.id = deals.brand_id
     WHERE invoices.source = 'fix_fee' AND invoices.section IS NULL${id === undefined ? '' : ' AND invoices.id = ?'}`,
  )
  const rows = id === undefined ? statement.all() : statement.all(id)
  return rows.map(({ id: source_id, amount, ...row }) => ({
    ...row,
    source: 'fix_fee',
    source_id,
    month: row.created_at.slice(0, 7),
    amount: ownShare(toCents(amount)),
  }))
}

function readClosureRows(id) {
  const statement = getDb().prepare(
    `SELECT month_closures.id, month_closures.created_at, month_closures.month,
            month_closures.streamer, month_closures.brand, month_closures.currency,
            month_closures.profit, month_closures.correction, month_closures.revenue_recipient,
            deals.brand_id, brands.company_name, brands.company_address, brands.tax_id
     FROM month_closures
     JOIN deals ON deals.id = month_closures.deal_id
     JOIN brands ON brands.id = deals.brand_id
     ${id === undefined ? '' : 'WHERE month_closures.id = ?'}`,
  )
  const rows = id === undefined ? statement.all() : statement.all(id)
  return rows.map(({ id: source_id, profit, correction, revenue_recipient, ...row }) => {
    const cents = toCents(profit) + toCents(correction)
    return {
      ...row,
      source: 'month_closure',
      source_id,
      // "|| 0" turns -0 into 0.
      amount: revenue_recipient === 'talents' ? cents / 100 || 0 : ownShare(cents),
    }
  })
}

// Where each source's rows are read, and the our_invoices column that points back at them.
const SOURCES = {
  fix_fee: { read: readFixFeeRows, column: 'invoice_id' },
  month_closure: { read: readClosureRows, column: 'month_closure_id' },
}

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

const getRow = id => getDb().prepare('SELECT * FROM our_invoices WHERE id = ?').get(id)

const findBySource = (column, sourceId) =>
  getDb().prepare(`SELECT * FROM our_invoices WHERE ${column} = ?`).get(sourceId)

const findAccumulated = (column, sourceId) =>
  getDb().prepare(`SELECT * FROM accumulated_revenue WHERE ${column} = ?`).get(sourceId)

const ALREADY_INVOICED = 'An invoice has already been generated for this row.'

// The payment details are left out on purpose: only getOurInvoice adds them.
export function toPublicOurInvoice(row) {
  if (!row) return null
  return {
    id: row.id,
    number: `TH-${String(row.id).padStart(5, '0')}`,
    source: row.source,
    status: row.status,
    invoice_id: row.invoice_id,
    month_closure_id: row.month_closure_id,
    month: row.month,
    streamer: row.streamer,
    brand: row.brand || null,
    payment_type: row.payment_type,
    amount: row.amount,
    currency: row.currency,
    created_at: row.created_at,
  }
}

// Rows with nothing to invoice stay in the list. Accumulated rows are left out until their brand's
// total is invoiced, and then name that shared invoice.
export function listRevenue() {
  const generated = getDb().prepare('SELECT * FROM our_invoices').all()
  const accumulated = getDb().prepare('SELECT * FROM accumulated_revenue').all()
  const byId = new Map(generated.map(row => [row.id, toPublicOurInvoice(row)]))

  return Object.values(SOURCES)
    .flatMap(({ read, column }) => {
      const bySource = new Map(generated.map(row => [row[column], toPublicOurInvoice(row)]))
      const moved = new Map(accumulated.map(row => [row[column], row.our_invoice_id]))
      const rows = read().filter(row => moved.get(row.source_id) !== null)
      return rows.map(row => {
        const invoice = bySource.get(row.source_id) ?? byId.get(moved.get(row.source_id))
        return {
          source: row.source,
          source_id: row.source_id,
          streamer: row.streamer,
          brand: row.brand,
          month: row.month,
          amount: row.amount,
          currency: row.currency,
          missing_brand_fields: missingBrandFields(row),
          our_invoice: invoice ? { id: invoice.id, number: invoice.number } : null,
          created_at: row.created_at,
        }
      })
    })
    .sort(
      (a, b) =>
        compare(b.month, a.month) ||
        compare(b.created_at, a.created_at) ||
        compare(a.source, b.source) ||
        b.source_id - a.source_id,
    )
}

// revenue_recipient is null for a fix fee item.
const listItems = ourInvoiceId =>
  getDb()
    .prepare(
      `SELECT accumulated_revenue.source, accumulated_revenue.month, accumulated_revenue.streamer,
              accumulated_revenue.amount, month_closures.revenue_recipient
       FROM accumulated_revenue
       LEFT JOIN month_closures ON month_closures.id = accumulated_revenue.month_closure_id
       WHERE accumulated_revenue.our_invoice_id = ?
       ORDER BY accumulated_revenue.month, accumulated_revenue.id`,
    )
    .all(ourInvoiceId)

// Null for an invoice that is not for one closed month, as it has no month_closure_id.
const closureRecipient = closureId =>
  getDb()
    .prepare('SELECT revenue_recipient FROM month_closures WHERE id = ?')
    .pluck()
    .get(closureId) ?? null

// Every invoice of ours, to brands and to clients, newest first.
export function listOurInvoices() {
  return getDb()
    .prepare('SELECT * FROM our_invoices ORDER BY id DESC')
    .all()
    .map(toPublicOurInvoice)
}

export function getOurInvoice(id) {
  const row = getRow(id)
  if (!row) return null
  return {
    ...toPublicOurInvoice(row),
    company_name: row.company_name || null,
    company_address: row.company_address || null,
    tax_id: row.tax_id || null,
    revenue_recipient: closureRecipient(row.month_closure_id),
    payment_details: JSON.parse(row.payment_details),
    ...(row.source === 'accumulated' && { items: listItems(row.id) }),
  }
}

// The checks a revenue row must pass to be invoiced or accumulated. Stops at the first problem.
function findOpenRow(body) {
  const { source, source_id } = body ?? {}

  // hasOwn turns its key into a string, so ['fix_fee'] would pass without the type check.
  const known = typeof source === 'string' && Object.hasOwn(SOURCES, source)
  if (!known || !Number.isSafeInteger(source_id)) {
    return { error: 'Choose a revenue row', status: 400 }
  }
  const { read, column } = SOURCES[source]
  const [row] = read(source_id)
  if (!row) return { error: 'Revenue row not found', status: 404 }
  if (findBySource(column, source_id)) return { error: ALREADY_INVOICED, status: 409 }
  const accumulated = findAccumulated(column, source_id)
  if (accumulated) {
    const error =
      accumulated.our_invoice_id === null
        ? 'This row is already in Accumulated Revenue.'
        : ALREADY_INVOICED
    return { error, status: 409 }
  }
  const { amount } = row
  if (amount <= 0) return { error: 'This row has no amount to invoice', status: 400 }
  return { row, column, amount }
}

// The last checks before an invoice: the brand's company fields, then Talents' own payment method.
export function checkInvoiceDetails(brandFields, payment_type) {
  const missing = missingBrandFields(brandFields)
  if (missing.length) {
    return { error: `Add these to the brand first: ${missing.join(', ')}`, status: 400 }
  }
  return checkTalentsMethod(payment_type)
}

function checkTalentsMethod(payment_type) {
  if (!PAYMENT_TYPES.some(option => option.value === payment_type)) {
    return { error: 'Choose Crypto or Bank', status: 400 }
  }
  const method = listTalentsPaymentMethods().find(item => item.type === payment_type)
  if (!method.complete) {
    return { error: 'The Talents payment details are not filled in', status: 400 }
  }
  return { payment_type, payment_details: JSON.stringify(pickFields(payment_type, method)) }
}

// Stops at the first problem. The amount and the payment details are read from the database, never
// from the body.
export function validateOurInvoice(body) {
  const found = findOpenRow(body)
  if (found.error) return found
  const { row, column, amount } = found
  const details = checkInvoiceDetails(row, body.payment_type)
  if (details.error) return details

  return {
    value: {
      source: row.source,
      invoice_id: null,
      month_closure_id: null,
      [column]: row.source_id,
      client_id: null,
      month: row.month,
      streamer: row.streamer,
      brand: row.brand,
      company_name: row.company_name,
      company_address: row.company_address,
      tax_id: row.tax_id,
      ...details,
      amount,
      currency: row.currency,
    },
  }
}

// Takes the value validateOurInvoice returned, never a raw request body. Validation and insert run
// synchronously in one request on one process, so two requests cannot both invoice the same row: put
// no await between them.
export function createOurInvoice(value) {
  const info = getDb()
    .prepare(
      `INSERT INTO our_invoices (
         source, invoice_id, month_closure_id, client_id, month, streamer, brand, company_name,
         company_address, tax_id, payment_type, payment_details, amount, currency
       ) VALUES (
         @source, @invoice_id, @month_closure_id, @client_id, @month, @streamer, @brand,
         @company_name, @company_address, @tax_id, @payment_type, @payment_details, @amount,
         @currency
       )`,
    )
    .run(value)
  return toPublicOurInvoice(getRow(info.lastInsertRowid))
}

// Missing brand details do not block accumulating: they are needed only to invoice.
export function validateAccumulation(body) {
  const found = findOpenRow(body)
  if (found.error) return found
  const { row, column, amount } = found

  return {
    value: {
      source: row.source,
      invoice_id: null,
      month_closure_id: null,
      [column]: row.source_id,
      brand_id: row.brand_id,
      month: row.month,
      streamer: row.streamer,
      amount,
      currency: row.currency,
    },
  }
}

// Takes the value validateAccumulation returned, never a raw request body. As with createOurInvoice,
// put no await between validation and insert, or a row could be both invoiced and accumulated.
export function createAccumulation(value) {
  getDb()
    .prepare(
      `INSERT INTO accumulated_revenue (
         source, invoice_id, month_closure_id, brand_id, month, streamer, amount, currency
       ) VALUES (
         @source, @invoice_id, @month_closure_id, @brand_id, @month, @streamer, @amount, @currency
       )`,
    )
    .run(value)
  return { source: value.source, source_id: value[SOURCES[value.source].column] }
}

// The rows not yet invoiced, one total per brand and currency. The name and company fields are the
// brand's current ones.
export function listAccumulated() {
  const rows = getDb()
    .prepare(
      `SELECT accumulated_revenue.brand_id, accumulated_revenue.currency,
              accumulated_revenue.amount, brands.brand, brands.company_name,
              brands.company_address, brands.tax_id
       FROM accumulated_revenue
       JOIN brands ON brands.id = accumulated_revenue.brand_id
       WHERE accumulated_revenue.our_invoice_id IS NULL`,
    )
    .all()

  const totals = new Map()
  for (const row of rows) {
    const key = `${row.brand_id} ${row.currency}`
    const total = totals.get(key) ?? { ...row, cents: 0 }
    total.cents += toCents(row.amount)
    totals.set(key, total)
  }

  return [...totals.values()]
    .sort(
      (a, b) =>
        compare(a.brand.toLowerCase(), b.brand.toLowerCase()) || compare(a.currency, b.currency),
    )
    .map(total => ({
      brand_id: total.brand_id,
      brand: total.brand,
      currency: total.currency,
      amount: total.cents / 100,
      missing_brand_fields: missingBrandFields(total),
    }))
}

// The body's amount only confirms what the user saw: the stored amount is always the server's.
// Stops at the first problem.
export function validateAccumulatedInvoice(body) {
  const { brand_id, currency, amount, payment_type } = body ?? {}

  if (!Number.isSafeInteger(brand_id) || typeof currency !== 'string') {
    return { error: 'Choose a brand', status: 400 }
  }
  // In the order of the invoice's items: see listItems.
  const rows = getDb()
    .prepare(
      `SELECT accumulated_revenue.month, accumulated_revenue.streamer, accumulated_revenue.amount,
              brands.brand, brands.company_name, brands.company_address, brands.tax_id
       FROM accumulated_revenue
       JOIN brands ON brands.id = accumulated_revenue.brand_id
       WHERE accumulated_revenue.our_invoice_id IS NULL
         AND accumulated_revenue.brand_id = ? AND accumulated_revenue.currency = ?
       ORDER BY accumulated_revenue.month, accumulated_revenue.id`,
    )
    .all(brand_id, currency)
  if (!rows.length) return { error: 'Nothing is accumulated for this brand', status: 404 }

  const cents = rows.reduce((sum, row) => sum + toCents(row.amount), 0)
  if (typeof amount !== 'number' || toCents(amount) !== cents) {
    return { error: 'The accumulated amount has changed. Refresh the page.', status: 409 }
  }
  const [brand] = rows
  const details = checkInvoiceDetails({ ...brand, currency }, payment_type)
  if (details.error) return details

  return {
    brand_id,
    value: {
      source: 'accumulated',
      invoice_id: null,
      month_closure_id: null,
      client_id: null,
      month: rows.at(-1).month,
      streamer: [...new Set(rows.map(row => row.streamer))].join(', '),
      brand: brand.brand,
      company_name: brand.company_name,
      company_address: brand.company_address,
      tax_id: brand.tax_id,
      ...details,
      amount: cents / 100,
      currency,
    },
  }
}

// Takes what validateAccumulatedInvoice returned, never a raw request body. As with
// createOurInvoice, put no await between validation and this call, or the same rows could be
// invoiced twice.
export function createAccumulatedInvoice(value, brandId) {
  const db = getDb()
  return db.transaction(() => {
    const invoice = createOurInvoice(value)
    db.prepare(
      `UPDATE accumulated_revenue SET our_invoice_id = ?
       WHERE our_invoice_id IS NULL AND brand_id = ? AND currency = ?`,
    ).run(invoice.id, brandId, value.currency)
    return invoice
  })()
}

// A payment requested from a client. Stops at the first problem. A client of any status is accepted,
// as they can still owe money. The currency follows the payment type, never the body.
export function validateClientInvoice(body) {
  const { client_id, payment_type, amount } = body ?? {}

  if (!Number.isSafeInteger(client_id)) return { error: 'Choose a client', status: 400 }
  const client = getClient(client_id)
  if (!client) return { error: 'Client not found', status: 404 }
  const details = checkTalentsMethod(payment_type)
  if (details.error) return details
  if (!isAmount(amount) || amount === 0) {
    return { error: 'Amount must be more than 0, with up to 2 decimals', status: 400 }
  }

  return {
    value: {
      source: 'client_fee',
      invoice_id: null,
      month_closure_id: null,
      client_id,
      // UTC, like created_at.
      month: new Date().toISOString().slice(0, 7),
      streamer: client.streamer,
      brand: '',
      company_name: '',
      company_address: '',
      tax_id: '',
      ...details,
      amount,
      currency: CLIENT_FEE_CURRENCIES[payment_type],
    },
  }
}

export function moveOurInvoice(id, body) {
  const result = changeInvoiceStatus('our_invoices', id, body)
  if (result.error) return result
  return { value: toPublicOurInvoice(getRow(id)) }
}

export function invoiceHasOurInvoice(invoiceId) {
  return Boolean(
    findBySource('invoice_id', invoiceId) || findAccumulated('invoice_id', invoiceId),
  )
}
