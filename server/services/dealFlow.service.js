// The new Revenue and Fix Fees flow, shared by both. It has its own tables, which the old AFF
// Invoicing and Our Invoices never read. Money is added and compared in whole cents. Validation and
// insert run synchronously in one request on one process, so two requests cannot both spend the
// same balance: put no await between them.
import { getDb } from '../db/database.js'
import { PAYMENT_RECIPIENTS } from '../../shared/clientOptions.js'
import { buildInvoice, missingBrandFields, ownShare, toCents } from './invoices.service.js'

// The column of deal_invoices and deal_accumulations that names what a kind's balance belongs to.
const SOURCE_COLUMNS = { fix_fee: 'deal_id', revenue: 'closure_id' }

const sumCents = rows => rows.reduce((sum, row) => sum + toCents(row.amount), 0)

// What is already spent of a deal's Fix Fee, or of a closed month's revenue, in cents.
export function spentCents(kind, id) {
  const column = SOURCE_COLUMNS[kind]
  const sum = (table, condition) =>
    sumCents(
      getDb()
        .prepare(`SELECT amount FROM ${table} WHERE kind = ? AND ${column} = ?${condition}`)
        .all(kind, id),
    )
  return {
    invoiced: sum('deal_invoices', ' AND grouped = 0'),
    accumulated: sum('deal_accumulations', ''),
  }
}

export function dealUsedInFlow(dealId) {
  return ['revenue_closures', 'deal_accumulations', 'deal_invoices'].some(table =>
    Boolean(getDb().prepare(`SELECT 1 FROM ${table} WHERE deal_id = ?`).get(dealId)),
  )
}

const getRow = id => getDb().prepare('SELECT * FROM deal_invoices WHERE id = ?').get(id)

// The payment details are left out on purpose: only getDealInvoice adds them.
export function toPublicDealInvoice(row) {
  if (!row) return null
  return {
    id: row.id,
    number: `IN-${String(row.id).padStart(5, '0')}`,
    kind: row.kind,
    grouped: Boolean(row.grouped),
    status: row.status,
    receiver: row.receiver,
    payment_type: row.payment_type,
    streamer: row.streamer,
    brand: row.brand,
    month: row.month,
    amount: row.amount,
    currency: row.currency,
    created_at: row.created_at,
  }
}

export function getDealInvoice(id) {
  const row = getRow(id)
  if (!row) return null
  return {
    ...toPublicDealInvoice(row),
    company_name: row.company_name,
    company_address: row.company_address,
    tax_id: row.tax_id,
    payment_details: JSON.parse(row.payment_details),
  }
}

// For Payments, newest first. username is the client's, null for a Talents group.
export function listDealInvoices() {
  return getDb()
    .prepare(
      `SELECT deal_invoices.*, clients.username
       FROM deal_invoices
       LEFT JOIN clients ON clients.id = deal_invoices.client_id
       ORDER BY deal_invoices.id DESC`,
    )
    .all()
    .map(row => ({ ...toPublicDealInvoice(row), username: row.username }))
}

// Balances are sums over the rows that exist, so deleting an invoice gives its amount back to its
// deal, closed month or group. An invoice of a settled group first reopens the whole group: every
// accumulation and invoice the same settled_by marked. It runs synchronously: put no await in it.
export function deleteDealInvoice(id) {
  const db = getDb()
  const row = getRow(id)
  if (!row) return { error: 'Invoice not found', status: 404 }
  if (row.status === 'received') {
    return { error: 'A received invoice cannot be deleted. Return it to Sent first.', status: 409 }
  }
  if (row.talents_invoice_id !== null) {
    const { status } = db
      .prepare('SELECT status FROM talents_invoices WHERE id = ?')
      .get(row.talents_invoice_id)
    const number = `TR-${String(row.talents_invoice_id).padStart(5, '0')}`
    const part = `This invoice is part of Talents invoice ${number}`
    const error =
      status === 'paid'
        ? `${part}, which is paid, so it cannot be deleted.`
        : `${part}. Return that one to Balance first.`
    return { error, status: 409 }
  }
  db.transaction(() => {
    if (row.settled_by !== null) {
      for (const table of ['deal_accumulations', 'deal_invoices']) {
        db.prepare(`UPDATE ${table} SET settled_by = NULL WHERE settled_by = ?`).run(row.settled_by)
      }
    }
    db.prepare('DELETE FROM deal_invoices WHERE id = ?').run(id)
  })()
  return {}
}

// A deal_invoices value from what buildInvoice made. keys says what the invoice is for.
export function toDealInvoiceValue(built, keys) {
  const { section, source, deal_id, month_closure_id, ...shown } = built
  return { ...shown, ...keys }
}

// Takes a validated value, never a raw request body.
export function createDealInvoice(value) {
  const info = getDb()
    .prepare(
      `INSERT INTO deal_invoices (
         kind, grouped, deal_id, closure_id, brand_id, client_id, receiver, currency, streamer,
         brand, company_name, company_address, tax_id, month, payment_type, payment_details, amount
       ) VALUES (
         @kind, @grouped, @deal_id, @closure_id, @brand_id, @client_id, @receiver, @currency,
         @streamer, @brand, @company_name, @company_address, @tax_id, @month, @payment_type,
         @payment_details, @amount
       )`,
    )
    .run(value)
  return toPublicDealInvoice(getRow(info.lastInsertRowid))
}

// Takes a validated value, like createDealInvoice.
export function addAccumulation(value) {
  getDb()
    .prepare(
      `INSERT INTO deal_accumulations (
         kind, deal_id, closure_id, brand_id, client_id, receiver, currency, streamer, amount,
         source_created_at
       ) VALUES (
         @kind, @deal_id, @closure_id, @brand_id, @client_id, @receiver, @currency, @streamer,
         @amount, @source_created_at
       )`,
    )
    .run(value)
}

// A group is a brand, currency and receiver, and also a client when the streamer receives: all of a
// brand's Talents amounts are one group. clientId is null for a Talents group.
const groupClientId = row => (row.receiver === 'streamer' ? row.client_id : null)
const groupKey = row => JSON.stringify([row.brand_id, row.currency, row.receiver, groupClientId(row)])

const IN_GROUP = `kind = @kind AND brand_id = @brand_id AND currency = @currency
  AND receiver = @receiver AND (@client_id IS NULL OR client_id = @client_id) AND settled_by IS NULL`

// The group's accumulations not yet settled, oldest first, with the brand's current fields.
function openAccumulations(group) {
  return getDb()
    .prepare(
      `SELECT open.amount, open.streamer, brands.brand, brands.company_name,
              brands.company_address, brands.tax_id
       FROM (SELECT * FROM deal_accumulations WHERE ${IN_GROUP}) AS open
       JOIN brands ON brands.id = open.brand_id
       ORDER BY open.id`,
    )
    .all(group)
}

const openInvoicedCents = group =>
  sumCents(
    getDb()
      .prepare(`SELECT amount FROM deal_invoices WHERE grouped = 1 AND ${IN_GROUP}`)
      .all(group),
  )

const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)

// One row per group with something not yet settled. Names and company fields are the current ones.
export function listAccumulated(kind) {
  const rows = getDb()
    .prepare(
      `SELECT deal_accumulations.brand_id, deal_accumulations.client_id,
              deal_accumulations.receiver, deal_accumulations.currency, deal_accumulations.amount,
              deal_accumulations.source_created_at, deals.payment_method_id, clients.username,
              clients.streamer, brands.brand, brands.company_name, brands.company_address,
              brands.tax_id
       FROM deal_accumulations
       JOIN deals ON deals.id = deal_accumulations.deal_id
       JOIN clients ON clients.id = deal_accumulations.client_id
       JOIN brands ON brands.id = deal_accumulations.brand_id
       WHERE deal_accumulations.kind = ? AND deal_accumulations.settled_by IS NULL`,
    )
    .all(kind)

  const groups = new Map()
  for (const row of rows) {
    const key = groupKey(row)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }

  return [...groups.values()]
    .map(items => {
      const [first] = items
      const { brand_id, currency, receiver, payment_method_id } = first
      const client_id = groupClientId(first)
      const cents = sumCents(items)
      const invoiced = openInvoicedCents({ kind, brand_id, currency, receiver, client_id })
      const oneClient = client_id !== null
      return {
        brand_id,
        client_id,
        receiver,
        currency,
        brand: first.brand,
        username: oneClient ? first.username : null,
        streamer: oneClient ? first.streamer : null,
        amount: cents / 100,
        talents_share: ownShare(cents),
        balance: (cents - invoiced) / 100,
        payment_method_id: items.every(item => item.payment_method_id === payment_method_id)
          ? payment_method_id
          : null,
        missing_brand_fields: missingBrandFields(first),
        created_at: items.map(item => item.source_created_at).sort()[0],
      }
    })
    .sort(
      (a, b) =>
        compare(a.brand.toLowerCase(), b.brand.toLowerCase()) ||
        compare(a.receiver, b.receiver) ||
        compare(a.streamer ?? '', b.streamer ?? '') ||
        compare(a.currency, b.currency),
    )
}

// Stops at the first problem. The amounts, names and payment details are read from the database.
export function validateGroupInvoice(kind, body) {
  const input = body ?? {}
  const { brand_id, currency, receiver } = input
  const client_id = receiver === 'streamer' ? input.client_id : null
  if (
    !Number.isSafeInteger(brand_id) ||
    typeof currency !== 'string' ||
    !PAYMENT_RECIPIENTS.some(option => option.value === receiver) ||
    (receiver === 'streamer' && !Number.isSafeInteger(client_id))
  ) {
    return { error: 'Choose a brand', status: 400 }
  }

  const group = { kind, brand_id, currency, receiver, client_id }
  const rows = openAccumulations(group)
  if (!rows.length) return { error: 'Nothing is accumulated for this brand', status: 404 }
  const [brand] = rows

  const deal = {
    id: null,
    client_id,
    brand: brand.brand,
    streamer: [...new Set(rows.map(row => row.streamer))].join(', '),
    currency,
    company_name: brand.company_name,
    company_address: brand.company_address,
    tax_id: brand.tax_id,
    payment_recipient: receiver,
  }
  const { value, error } = buildInvoice(input, deal, {
    source: kind,
    balance: (sumCents(rows) - openInvoicedCents(group)) / 100,
    month_closure_id: null,
    month: null,
  })
  if (error) return { error, status: 400 }

  return {
    value: toDealInvoiceValue(value, {
      kind,
      grouped: 1,
      deal_id: null,
      closure_id: null,
      brand_id,
      client_id,
    }),
  }
}

// Takes the value validateGroupInvoice returned, never a raw request body. When the invoice brings
// the group's balance to 0, the group is settled, so a later accumulation starts a new total.
export function createGroupInvoice(value) {
  const db = getDb()
  return db.transaction(() => {
    const invoice = createDealInvoice(value)
    const { kind, brand_id, currency, receiver, client_id } = value
    const group = { kind, brand_id, currency, receiver, client_id }
    if (sumCents(openAccumulations(group)) === openInvoicedCents(group)) {
      for (const [table, condition] of [
        ['deal_accumulations', ''],
        ['deal_invoices', 'grouped = 1 AND '],
      ]) {
        db.prepare(`UPDATE ${table} SET settled_by = @invoice_id WHERE ${condition}${IN_GROUP}`).run({
          ...group,
          invoice_id: invoice.id,
        })
      }
    }
    return invoice
  })()
}
