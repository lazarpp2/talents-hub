import { getDb } from '../db/database.js'
import { PAYMENT_RECIPIENTS, PAYMENT_TYPES } from '../../shared/clientOptions.js'
import { getPaymentMethod, validatePaymentMethod } from './clientPaymentMethods.service.js'
import { isAmount } from './deals.service.js'
import { changeInvoiceStatus } from './invoiceStatus.service.js'
import { getPaymentDetails } from './paymentDetails.service.js'

// The payment details fields an invoice copies, per type.
const PAYMENT_FIELDS = {
  crypto: ['currency', 'wallet', 'network'],
  bank: ['company', 'iban', 'address', 'tax_id'],
}

// The brand fields a proforma needs, in the order they are reported.
const BRAND_FIELDS = [
  ['company_name', 'Company Name'],
  ['company_address', 'Company Address'],
  ['tax_id', 'Tax ID'],
  ['currency', 'Currency'],
]

// Money is added and compared in whole cents, so 0.1 + 0.2 is exactly 0.3.
export const toCents = value => Math.round(value * 100)

// Talents' 10% of an amount in whole cents, in currency units. "|| 0" turns -0 into 0.
export const ownShare = cents => Math.round(cents / 10) / 100 || 0

export const pickFields = (type, source) =>
  Object.fromEntries(PAYMENT_FIELDS[type].map(field => [field, source[field]]))

const SELECT_DEALS = `
  SELECT deals.id, deals.client_id, deals.brand_id, deals.fix_fee, deals.payment_recipient,
         deals.payment_method_id, deals.created_at, clients.username, clients.streamer,
         brands.brand, brands.currency, brands.company_name, brands.company_address, brands.tax_id
  FROM deals
  JOIN clients ON clients.id = deals.client_id
  JOIN brands ON brands.id = deals.brand_id
`

export const missingBrandFields = deal =>
  BRAND_FIELDS.filter(([field]) => !deal[field]).map(([, label]) => label)

export function fixFeeInvoiced(dealId) {
  const { cents } = getDb()
    .prepare(
      `SELECT COALESCE(SUM(CAST(ROUND(amount * 100) AS INTEGER)), 0) AS cents
       FROM invoices WHERE deal_id = ? AND source = 'fix_fee'`,
    )
    .get(dealId)
  return cents / 100
}

export function closureInvoiced(closureId) {
  const { cents } = getDb()
    .prepare(
      `SELECT COALESCE(SUM(CAST(ROUND(amount * 100) AS INTEGER)), 0) AS cents
       FROM invoices WHERE month_closure_id = ?`,
    )
    .get(closureId)
  return cents / 100
}

export function dealHasInvoices(dealId) {
  return Boolean(getDb().prepare('SELECT 1 FROM invoices WHERE deal_id = ?').get(dealId))
}

const fixFeeBalance = (deal, invoiced) => (toCents(deal.fix_fee) - toCents(invoiced)) / 100

export function listFixFees() {
  return getDb()
    .prepare(`${SELECT_DEALS} WHERE deals.fix_fee > 0 ORDER BY deals.id DESC`)
    .all()
    .map(deal => {
      const invoiced = fixFeeInvoiced(deal.id)
      return {
        deal_id: deal.id,
        client_id: deal.client_id,
        username: deal.username,
        streamer: deal.streamer,
        brand_id: deal.brand_id,
        brand: deal.brand,
        currency: deal.currency,
        fix_fee: deal.fix_fee,
        talents_share: ownShare(toCents(deal.fix_fee)),
        invoiced,
        balance: fixFeeBalance(deal, invoiced),
        payment_recipient: deal.payment_recipient,
        payment_method_id: deal.payment_method_id,
        missing_brand_fields: missingBrandFields(deal),
        created_at: deal.created_at,
      }
    })
}

// Talents' own details, which every proforma made out to Talents shows.
export function listTalentsPaymentMethods() {
  const details = getPaymentDetails()
  return PAYMENT_TYPES.map(({ value: type }) => ({
    type,
    complete: !validatePaymentMethod(type, details[type]).error,
    ...pickFields(type, details[type]),
  }))
}

// The payment details are left out on purpose: only getInvoice adds them.
export function toPublicInvoice(row) {
  if (!row) return null
  return {
    id: row.id,
    number: `PF-${String(row.id).padStart(5, '0')}`,
    source: row.source,
    section: row.section,
    status: row.status,
    deal_id: row.deal_id,
    month_closure_id: row.month_closure_id,
    month: row.month,
    streamer: row.streamer,
    brand: row.brand,
    receiver: row.receiver,
    payment_type: row.payment_type,
    amount: row.amount,
    currency: row.currency,
    created_at: row.created_at,
  }
}

export function listInvoices() {
  return getDb().prepare('SELECT * FROM invoices ORDER BY id DESC').all().map(toPublicInvoice)
}

const getRow = id => getDb().prepare('SELECT * FROM invoices WHERE id = ?').get(id)

export function getInvoice(id) {
  const row = getRow(id)
  if (!row) return null
  return {
    ...toPublicInvoice(row),
    company_name: row.company_name,
    company_address: row.company_address,
    tax_id: row.tax_id,
    payment_details: JSON.parse(row.payment_details),
  }
}

// The checks every source shares, stopping at the first problem. The payment details are read from
// the database, never from the input.
export function buildInvoice(input, deal, { source, balance, month_closure_id, month }) {
  const missing = missingBrandFields(deal)
  if (missing.length) return { error: `Add these to the brand first: ${missing.join(', ')}` }

  const { receiver } = input
  if (!PAYMENT_RECIPIENTS.some(option => option.value === receiver)) {
    return { error: 'Choose who receives the payment' }
  }

  let paymentType
  let details
  if (receiver === 'streamer') {
    const methodId = input.payment_method_id
    if (!Number.isSafeInteger(methodId)) return { error: 'Choose a payment method' }
    const method = getPaymentMethod(deal.client_id, methodId)
    if (!method) return { error: 'Payment method not found' }
    paymentType = method.type
    details = pickFields(paymentType, method)
  } else {
    paymentType = input.payment_type
    if (!PAYMENT_TYPES.some(option => option.value === paymentType)) {
      return { error: 'Choose Crypto or Bank' }
    }
    const method = listTalentsPaymentMethods().find(item => item.type === paymentType)
    if (!method.complete) return { error: 'The Talents payment details are not filled in' }
    details = pickFields(paymentType, method)
  }

  const { amount } = input
  if (!isAmount(amount) || amount === 0) {
    return { error: 'Invoice Amount must be more than 0, with up to 2 decimals' }
  }
  if (toCents(amount) > toCents(balance)) {
    return { error: 'Invoice Amount cannot be more than the available amount' }
  }

  // 'our' lists the invoice under Our Invoices. It is stored, so editing the deal later never moves
  // an issued invoice.
  const section =
    source === 'fix_fee' && deal.payment_recipient === 'talents' && receiver === 'talents'
      ? 'our'
      : null

  return {
    value: {
      source,
      section,
      deal_id: deal.id,
      month_closure_id,
      month,
      streamer: deal.streamer,
      brand: deal.brand,
      company_name: deal.company_name,
      company_address: deal.company_address,
      tax_id: deal.tax_id,
      receiver,
      payment_type: paymentType,
      payment_details: JSON.stringify(details),
      amount,
      currency: deal.currency,
    },
  }
}

// Stops at the first problem. The streamer, brand, currency and payment details are read from the
// database, never from the body.
export function validateFixFeeInvoice(body) {
  const input = body ?? {}

  const dealId = input.deal_id
  if (!Number.isSafeInteger(dealId)) return { error: 'Choose a deal' }
  const deal = getDb().prepare(`${SELECT_DEALS} WHERE deals.id = ?`).get(dealId)
  if (!deal) return { error: 'Deal not found' }
  if (!deal.fix_fee) return { error: 'This deal has no Fix Fee' }

  return buildInvoice(input, deal, {
    source: 'fix_fee',
    month_closure_id: null,
    month: null,
    balance: fixFeeBalance(deal, fixFeeInvoiced(dealId)),
  })
}

// The streamer, brand and currency are the closed month's own; the company fields are the brand's
// current ones.
export function validateClosureInvoice(body) {
  const input = body ?? {}

  const closureId = input.month_closure_id
  if (!Number.isSafeInteger(closureId)) return { error: 'Choose a closed month' }
  const closure = getDb().prepare('SELECT * FROM month_closures WHERE id = ?').get(closureId)
  if (!closure) return { error: 'Closed month not found' }
  if (closure.revenue_recipient === 'talents') {
    return { error: 'Talents takes the revenue of this closed month. Invoice it in Our Invoices.' }
  }
  const cents = toCents(closure.profit) + toCents(closure.correction)
  if (cents <= 0) return { error: 'This closed month has no amount to invoice' }
  const deal = getDb().prepare(`${SELECT_DEALS} WHERE deals.id = ?`).get(closure.deal_id)

  return buildInvoice(
    input,
    { ...deal, streamer: closure.streamer, brand: closure.brand, currency: closure.currency },
    {
      source: 'month_closure',
      month_closure_id: closure.id,
      month: closure.month,
      balance: (cents - toCents(closureInvoiced(closure.id))) / 100,
    },
  )
}

// Takes the value validateFixFeeInvoice or validateClosureInvoice returned, never a raw request body. Validation and insert
// run synchronously in one request on one process, so two requests cannot both spend the same
// balance: put no await between them.
export function createInvoice(value) {
  const info = getDb()
    .prepare(
      `INSERT INTO invoices (
         source, section, deal_id, month_closure_id, month, streamer, brand, company_name, company_address, tax_id, receiver,
         payment_type, payment_details, amount, currency
       ) VALUES (
         @source, @section, @deal_id, @month_closure_id, @month, @streamer, @brand, @company_name, @company_address, @tax_id, @receiver,
         @payment_type, @payment_details, @amount, @currency
       )`,
    )
    .run(value)
  return toPublicInvoice(getRow(info.lastInsertRowid))
}

export function moveInvoice(id, body) {
  const result = changeInvoiceStatus('invoices', id, body)
  if (result.error) return result
  return { value: toPublicInvoice(getRow(id)) }
}

// Fix fee and closed month balances are worked out from the rows, so deleting an invoice returns its
// amount to the deal's fix fee balance or to the closed month's balance.
export function deleteInvoice(id) {
  return getDb().prepare('DELETE FROM invoices WHERE id = ?').run(id).changes > 0
}
