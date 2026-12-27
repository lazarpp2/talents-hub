import { getDb } from '../db/database.js'
import { PAYMENT_TYPES } from '../../shared/clientOptions.js'
import {
  listTalentsPaymentMethods,
  missingBrandFields,
  pickFields,
  toCents,
} from './invoices.service.js'

// Talents' 10% of an amount in whole cents, in currency units. "|| 0" turns -0 into 0.
const ownShare = cents => Math.round(cents / 10) / 100 || 0

// The two readers give rows of the same shape. The streamer, brand, currency and month belong to the
// source row; the company fields are the brand's current ones. An id narrows the result to one row.
function readFixFeeRows(id) {
  const statement = getDb().prepare(
    `SELECT invoices.id, invoices.created_at, invoices.streamer, invoices.brand, invoices.currency,
            invoices.amount, brands.company_name, brands.company_address, brands.tax_id
     FROM invoices
     JOIN deals ON deals.id = invoices.deal_id
     JOIN brands ON brands.id = deals.brand_id
     WHERE invoices.source = 'fix_fee'${id === undefined ? '' : ' AND invoices.id = ?'}`,
  )
  const rows = id === undefined ? statement.all() : statement.all(id)
  return rows.map(({ id: source_id, amount, ...row }) => ({
    ...row,
    source: 'fix_fee',
    source_id,
    month: row.created_at.slice(0, 7),
    cents: toCents(amount),
  }))
}

function readClosureRows(id) {
  const statement = getDb().prepare(
    `SELECT month_closures.id, month_closures.created_at, month_closures.month,
            month_closures.streamer, month_closures.brand, month_closures.currency,
            month_closures.profit, month_closures.correction,
            brands.company_name, brands.company_address, brands.tax_id
     FROM month_closures
     JOIN deals ON deals.id = month_closures.deal_id
     JOIN brands ON brands.id = deals.brand_id
     ${id === undefined ? '' : 'WHERE month_closures.id = ?'}`,
  )
  const rows = id === undefined ? statement.all() : statement.all(id)
  return rows.map(({ id: source_id, profit, correction, ...row }) => ({
    ...row,
    source: 'month_closure',
    source_id,
    cents: toCents(profit) + toCents(correction),
  }))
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

// The payment details are left out on purpose: only getOurInvoice adds them.
export function toPublicOurInvoice(row) {
  if (!row) return null
  return {
    id: row.id,
    number: `TH-${String(row.id).padStart(5, '0')}`,
    source: row.source,
    invoice_id: row.invoice_id,
    month_closure_id: row.month_closure_id,
    month: row.month,
    streamer: row.streamer,
    brand: row.brand,
    payment_type: row.payment_type,
    amount: row.amount,
    currency: row.currency,
    created_at: row.created_at,
  }
}

// Rows with nothing to invoice stay in the list.
export function listRevenue() {
  const generated = getDb().prepare('SELECT * FROM our_invoices').all()

  return Object.values(SOURCES)
    .flatMap(({ read, column }) => {
      const bySource = new Map(generated.map(row => [row[column], toPublicOurInvoice(row)]))
      return read().map(row => {
        const invoice = bySource.get(row.source_id)
        return {
          source: row.source,
          source_id: row.source_id,
          streamer: row.streamer,
          brand: row.brand,
          month: row.month,
          amount: ownShare(row.cents),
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

export function getOurInvoice(id) {
  const row = getRow(id)
  if (!row) return null
  return {
    ...toPublicOurInvoice(row),
    company_name: row.company_name,
    company_address: row.company_address,
    tax_id: row.tax_id,
    payment_details: JSON.parse(row.payment_details),
  }
}

// Stops at the first problem. The amount and the payment details are read from the database, never
// from the body.
export function validateOurInvoice(body) {
  const { source, source_id, payment_type } = body ?? {}

  // hasOwn turns its key into a string, so ['fix_fee'] would pass without the type check.
  const known = typeof source === 'string' && Object.hasOwn(SOURCES, source)
  if (!known || !Number.isSafeInteger(source_id)) {
    return { error: 'Choose a revenue row', status: 400 }
  }
  const { read, column } = SOURCES[source]
  const [row] = read(source_id)
  if (!row) return { error: 'Revenue row not found', status: 404 }
  if (findBySource(column, source_id)) {
    return { error: 'An invoice has already been generated for this row.', status: 409 }
  }
  const amount = ownShare(row.cents)
  if (amount <= 0) return { error: 'This row has no amount to invoice', status: 400 }
  const missing = missingBrandFields(row)
  if (missing.length) {
    return { error: `Add these to the brand first: ${missing.join(', ')}`, status: 400 }
  }
  if (!PAYMENT_TYPES.some(option => option.value === payment_type)) {
    return { error: 'Choose Crypto or Bank', status: 400 }
  }
  const method = listTalentsPaymentMethods().find(item => item.type === payment_type)
  if (!method.complete) {
    return { error: 'The Talents payment details are not filled in', status: 400 }
  }

  return {
    value: {
      source,
      invoice_id: null,
      month_closure_id: null,
      [column]: source_id,
      month: row.month,
      streamer: row.streamer,
      brand: row.brand,
      company_name: row.company_name,
      company_address: row.company_address,
      tax_id: row.tax_id,
      payment_type,
      payment_details: JSON.stringify(pickFields(payment_type, method)),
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
         source, invoice_id, month_closure_id, month, streamer, brand, company_name,
         company_address, tax_id, payment_type, payment_details, amount, currency
       ) VALUES (
         @source, @invoice_id, @month_closure_id, @month, @streamer, @brand, @company_name,
         @company_address, @tax_id, @payment_type, @payment_details, @amount, @currency
       )`,
    )
    .run(value)
  return toPublicOurInvoice(getRow(info.lastInsertRowid))
}

export function invoiceHasOurInvoice(invoiceId) {
  return Boolean(findBySource('invoice_id', invoiceId))
}
