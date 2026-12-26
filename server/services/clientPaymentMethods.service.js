import { getDb } from '../db/database.js'
import { PAYMENT_TYPES } from '../../shared/clientOptions.js'
import { validateBank, validateCrypto } from './paymentDetails.service.js'

const FIELDS = {
  crypto: ['currency', 'wallet', 'network'],
  bank: ['company', 'iban', 'address', 'tax_id'],
}

const VALIDATORS = { crypto: validateCrypto, bank: validateBank }

// Checked in this order. Every other field is optional.
const REQUIRED = {
  crypto: [['currency', 'Currency'], ['wallet', 'Wallet'], ['network', 'Network']],
  bank: [['iban', 'IBAN']],
}

export function toPublicPaymentMethod(row) {
  if (!row) return null
  return {
    id: row.id,
    client_id: row.client_id,
    type: row.type,
    ...Object.fromEntries(FIELDS[row.type].map(field => [field, row[field]])),
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export function listPaymentMethods(clientId) {
  return getDb()
    .prepare('SELECT * FROM client_payment_methods WHERE client_id = ? ORDER BY id DESC')
    .all(clientId)
    .map(toPublicPaymentMethod)
}

export function getPaymentMethod(clientId, id) {
  return toPublicPaymentMethod(
    getDb()
      .prepare('SELECT * FROM client_payment_methods WHERE client_id = ? AND id = ?')
      .get(clientId, id),
  )
}

// The columns of the other type are not in the validated value, so they are stored as NULL.
const toColumns = value => ({
  currency: null,
  wallet: null,
  network: null,
  company: null,
  iban: null,
  address: null,
  tax_id: null,
  ...value,
})

// Takes the value validatePaymentMethod returned, never a raw request body.
export function createPaymentMethod(clientId, type, value) {
  const info = getDb()
    .prepare(
      `INSERT INTO client_payment_methods (
         client_id, type, currency, wallet, network, company, iban, address, tax_id
       ) VALUES (
         @client_id, @type, @currency, @wallet, @network, @company, @iban, @address, @tax_id
       )`,
    )
    .run({ ...toColumns(value), client_id: clientId, type })
  return getPaymentMethod(clientId, info.lastInsertRowid)
}

// Like createPaymentMethod, takes a validated value. type never changes. Returns null when
// the client has no method with that id.
export function updatePaymentMethod(clientId, id, value) {
  const info = getDb()
    .prepare(
      `UPDATE client_payment_methods SET
         currency = @currency, wallet = @wallet, network = @network, company = @company,
         iban = @iban, address = @address, tax_id = @tax_id, updated_at = datetime('now')
       WHERE client_id = @client_id AND id = @id`,
    )
    .run({ ...toColumns(value), client_id: clientId, id })
  return info.changes ? getPaymentMethod(clientId, id) : null
}

export function deletePaymentMethod(clientId, id) {
  return (
    getDb()
      .prepare('DELETE FROM client_payment_methods WHERE client_id = ? AND id = ?')
      .run(clientId, id).changes > 0
  )
}

// Stops at the first problem.
export function validatePaymentMethod(type, body) {
  // Checked against the list first, so a name such as "toString" never reaches the lookups.
  if (!PAYMENT_TYPES.some(option => option.value === type)) return { error: 'Choose Crypto or Bank' }

  const { value, error } = VALIDATORS[type](body)
  if (error) return { error }

  const missing = REQUIRED[type].find(([field]) => value[field] === null)
  if (missing) return { error: `${missing[1]} is required` }

  return { value }
}
