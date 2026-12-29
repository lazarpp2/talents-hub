import { getDb } from '../db/database.js'
import { PAYMENT_RECIPIENTS, REVENUE_RECIPIENTS } from '../../shared/clientOptions.js'
import { getPaymentMethod } from './clientPaymentMethods.service.js'
import { isBlank, normalizeLink } from './links.js'
import { optionalText } from './text.js'

const MAX_DESCRIPTION_LENGTH = 255
const MAX_TOKEN_LENGTH = 2000
const MAX_AMOUNT = 1000000000
const MAX_PERCENT = 100
const MAX_STREAMS = 1000000

// api_token and payment_method are left out on purpose: one is a third-party credential and the
// other the client's payment details, so lists and write responses must not carry them. Only
// getDealWithToken adds them; listDealsWithToken adds the token for server-side use only.
export function toPublicDeal(row) {
  if (!row) return null
  return {
    id: row.id,
    client_id: row.client_id,
    brand_id: row.brand_id,
    username: row.username,
    streamer: row.streamer,
    main_geo: row.main_geo,
    brand: row.brand,
    cpa: row.cpa,
    rs_percent: row.rs_percent,
    fix_fee: row.fix_fee,
    streams_committed: row.streams_committed,
    description: row.description,
    revenue_recipient: row.revenue_recipient,
    base_url: row.base_url,
    payment_recipient: row.payment_recipient,
    payment_method_id: row.payment_method_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

// The client's and brand's names are not stored on a deal, so a rename shows on its deals.
const SELECT_DEALS = `
  SELECT deals.*, clients.username, clients.streamer, clients.main_geo, brands.brand
  FROM deals
  JOIN clients ON clients.id = deals.client_id
  JOIN brands ON brands.id = deals.brand_id
`

export function listDeals() {
  return getDb().prepare(`${SELECT_DEALS} ORDER BY deals.id DESC`).all().map(toPublicDeal)
}

// For server-side calls to the aff platform only: api_token must never be sent in a response.
export function listDealsWithToken() {
  return getDb()
    .prepare(`${SELECT_DEALS} ORDER BY deals.id DESC`)
    .all()
    .map(row => ({ ...toPublicDeal(row), api_token: row.api_token }))
}

const getRow = id => getDb().prepare(`${SELECT_DEALS} WHERE deals.id = ?`).get(id)

export function getDealWithToken(id) {
  const row = getRow(id)
  if (!row) return null
  return {
    ...toPublicDeal(row),
    api_token: row.api_token,
    payment_method:
      row.payment_method_id === null ? null : getPaymentMethod(row.client_id, row.payment_method_id),
  }
}

// Takes the value validateDeal returned, never a raw request body.
export function createDeal(value) {
  const info = getDb()
    .prepare(
      `INSERT INTO deals (
         client_id, brand_id, cpa, rs_percent, fix_fee, streams_committed, description,
         base_url, api_token, payment_recipient, payment_method_id, revenue_recipient
       ) VALUES (
         @client_id, @brand_id, @cpa, @rs_percent, @fix_fee, @streams_committed, @description,
         @base_url, @api_token, @payment_recipient, @payment_method_id, @revenue_recipient
       )`,
    )
    .run(value)
  return toPublicDeal(getRow(info.lastInsertRowid))
}

// Like createDeal, takes a validated value. Returns null when no row has that id.
export function updateDeal(id, value) {
  const info = getDb()
    .prepare(
      `UPDATE deals SET
         client_id = @client_id, brand_id = @brand_id, cpa = @cpa, rs_percent = @rs_percent,
         fix_fee = @fix_fee, streams_committed = @streams_committed, description = @description,
         base_url = @base_url, api_token = @api_token, payment_recipient = @payment_recipient,
         payment_method_id = @payment_method_id,
         revenue_recipient = @revenue_recipient, updated_at = datetime('now')
       WHERE id = @id`,
    )
    .run({ ...value, id })
  return info.changes ? toPublicDeal(getRow(id)) : null
}

export function deleteDeal(id) {
  return getDb().prepare('DELETE FROM deals WHERE id = ?').run(id).changes > 0
}

export function clientHasDeals(clientId) {
  return Boolean(getDb().prepare('SELECT 1 FROM deals WHERE client_id = ?').get(clientId))
}

export function paymentMethodHasDeals(id) {
  return Boolean(getDb().prepare('SELECT 1 FROM deals WHERE payment_method_id = ?').get(id))
}

export const isAmount = n =>
  Number.isFinite(n) && n >= 0 && n <= MAX_AMOUNT && Math.round(n * 100) / 100 === n

const isWholeUpTo = max => n => Number.isInteger(n) && n >= 0 && n <= max

const amountError = label => `${label} must be a number of 0 or more, with up to 2 decimals`

// Checks run in form order and stop at the first problem.
export function validateDeal(body) {
  const input = body ?? {}
  const value = {}

  for (const [key, table, missing, unknown] of [
    ['client_id', 'clients', 'Choose a client', 'Client not found'],
    ['brand_id', 'brands', 'Choose a brand', 'Brand not found'],
  ]) {
    const id = input[key]
    if (!Number.isSafeInteger(id)) return { error: missing }
    if (!getDb().prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(id)) return { error: unknown }
    value[key] = id
  }

  for (const [key, isValid, error] of [
    ['cpa', isAmount, amountError('CPA')],
    ['rs_percent', isWholeUpTo(MAX_PERCENT), 'RS% must be a whole number from 0 to 100'],
    ['fix_fee', isAmount, amountError('Fix Fee')],
    ['streams_committed', isWholeUpTo(MAX_STREAMS), 'Streams Committed must be a whole number of 0 or more'],
  ]) {
    const number = input[key] ?? null
    if (number !== null && !isValid(number)) return { error }
    value[key] = number
  }

  value.description = optionalText(input.description, MAX_DESCRIPTION_LENGTH)
  if (value.description === undefined) {
    return { error: `KPI / Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer` }
  }

  if (!REVENUE_RECIPIENTS.some(option => option.value === input.revenue_recipient)) {
    return { error: 'Choose who takes the revenue' }
  }
  value.revenue_recipient = input.revenue_recipient

  value.base_url = null
  if (!isBlank(input.base_url)) {
    value.base_url = normalizeLink(input.base_url)
    if (!value.base_url) return { error: 'Base URL is not a valid link' }
  }

  value.api_token = optionalText(input.api_token, MAX_TOKEN_LENGTH)
  if (value.api_token === undefined) return { error: 'API Token is not valid' }

  if (!PAYMENT_RECIPIENTS.some(option => option.value === input.payment_recipient)) {
    return { error: 'Choose who receives the payment' }
  }
  value.payment_recipient = input.payment_recipient

  value.payment_method_id = null
  if (value.payment_recipient === 'streamer') {
    const id = input.payment_method_id
    if (!Number.isSafeInteger(id)) return { error: 'Choose how the streamer is paid' }
    if (!getPaymentMethod(value.client_id, id)) return { error: 'Payment method not found' }
    value.payment_method_id = id
  }

  return { value }
}
