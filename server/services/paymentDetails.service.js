import { getDb } from '../db/database.js'
import { optionalText } from './text.js'

const MAX_TEXT_LENGTH = 100
const MAX_LONG_TEXT_LENGTH = 255
const IBAN_PATTERN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/

// Every field is null until it is saved, also before the row exists.
export function getPaymentDetails() {
  const row = getDb().prepare('SELECT * FROM payment_details WHERE id = 1').get()
  return {
    crypto: {
      currency: row?.crypto_currency ?? null,
      wallet: row?.crypto_wallet ?? null,
      network: row?.crypto_network ?? null,
    },
    bank: {
      company: row?.bank_company ?? null,
      iban: row?.bank_iban ?? null,
      address: row?.bank_address ?? null,
      tax_id: row?.bank_tax_id ?? null,
    },
  }
}

// Takes the value validateCrypto returned, never a raw request body.
export function saveCrypto(value) {
  getDb()
    .prepare(`
      INSERT INTO payment_details (id, crypto_currency, crypto_wallet, crypto_network)
      VALUES (1, @currency, @wallet, @network)
      ON CONFLICT(id) DO UPDATE SET
        crypto_currency = excluded.crypto_currency,
        crypto_wallet   = excluded.crypto_wallet,
        crypto_network  = excluded.crypto_network,
        updated_at      = datetime('now')
    `)
    .run(value)
  return getPaymentDetails().crypto
}

// Takes the value validateBank returned, never a raw request body.
export function saveBank(value) {
  getDb()
    .prepare(`
      INSERT INTO payment_details (id, bank_company, bank_iban, bank_address, bank_tax_id)
      VALUES (1, @company, @iban, @address, @tax_id)
      ON CONFLICT(id) DO UPDATE SET
        bank_company = excluded.bank_company,
        bank_iban    = excluded.bank_iban,
        bank_address = excluded.bank_address,
        bank_tax_id  = excluded.bank_tax_id,
        updated_at   = datetime('now')
    `)
    .run(value)
  return getPaymentDetails().bank
}

// The standard mod-97 check. The number is too large for a JavaScript number, so the
// remainder is worked out digit by digit.
function passesMod97(iban) {
  let remainder = 0
  for (const char of iban.slice(4) + iban.slice(0, 4)) {
    // Base 36 gives A = 10 ... Z = 35.
    for (const digit of String(parseInt(char, 36))) {
      remainder = (remainder * 10 + Number(digit)) % 97
    }
  }
  return remainder === 1
}

// Returns the compact uppercase IBAN, null when blank, or undefined when it is not valid.
function optionalIban(input) {
  const text = optionalText(input, MAX_TEXT_LENGTH)
  if (!text) return text
  const iban = text.replace(/\s/g, '').toUpperCase()
  return IBAN_PATTERN.test(iban) && passesMod97(iban) ? iban : undefined
}

// Checks run in form order and stop at the first problem.
export function validateCrypto(body) {
  const input = body ?? {}

  const currency = optionalText(input.currency, MAX_TEXT_LENGTH)
  if (currency === undefined) {
    return { error: `Currency must be text of ${MAX_TEXT_LENGTH} characters or fewer` }
  }

  // Letter case is kept: many wallet addresses are case-sensitive.
  const wallet = optionalText(input.wallet, MAX_LONG_TEXT_LENGTH)
  if (wallet === undefined) {
    return { error: `Wallet must be text of ${MAX_LONG_TEXT_LENGTH} characters or fewer` }
  }
  if (wallet !== null && /\s/.test(wallet)) return { error: 'Wallet must not contain spaces' }

  const network = optionalText(input.network, MAX_TEXT_LENGTH)
  if (network === undefined) {
    return { error: `Network must be text of ${MAX_TEXT_LENGTH} characters or fewer` }
  }

  return { value: { currency, wallet, network } }
}

// Checks run in form order and stop at the first problem.
export function validateBank(body) {
  const input = body ?? {}

  const company = optionalText(input.company, MAX_TEXT_LENGTH)
  if (company === undefined) {
    return { error: `Company must be text of ${MAX_TEXT_LENGTH} characters or fewer` }
  }

  const iban = optionalIban(input.iban)
  if (iban === undefined) return { error: 'IBAN is not valid' }

  const address = optionalText(input.address, MAX_LONG_TEXT_LENGTH)
  if (address === undefined) {
    return { error: `Address must be text of ${MAX_LONG_TEXT_LENGTH} characters or fewer` }
  }

  const taxId = optionalText(input.tax_id, MAX_TEXT_LENGTH)
  if (taxId === undefined) {
    return { error: `TAX ID must be text of ${MAX_TEXT_LENGTH} characters or fewer` }
  }

  return { value: { company, iban, address, tax_id: taxId } }
}
