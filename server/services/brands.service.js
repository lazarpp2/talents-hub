import { getDb } from '../db/database.js'
import { BRAND_CURRENCIES, PAYMENT_TYPES } from '../../shared/clientOptions.js'
import { COUNTRY_CODES } from '../../shared/countries.js'
import { isBlank, normalizeLink } from './links.js'
import { optionalText } from './text.js'

const MAX_TEXT_LENGTH = 100
const MAX_TOKEN_LENGTH = 2000
const MAX_EMAIL_LENGTH = 254
const MAX_ADDRESS_LENGTH = 255
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const countries = new Set(COUNTRY_CODES)

// api_token is left out on purpose: it is a third-party credential, so lists and write
// responses must not carry it. Only getBrandWithToken adds it.
export function toPublicBrand(row) {
  if (!row) return null
  return {
    id: row.id,
    brand: row.brand,
    base_url: row.base_url,
    aff_platform: row.aff_platform,
    main_geos: JSON.parse(row.main_geos),
    telegram: row.telegram,
    financial_email: row.financial_email,
    payment_type: row.payment_type,
    currency: row.currency,
    company_name: row.company_name,
    company_address: row.company_address,
    tax_id: row.tax_id,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export function listBrands() {
  return getDb().prepare('SELECT * FROM brands ORDER BY id DESC').all().map(toPublicBrand)
}

const getRow = id => getDb().prepare('SELECT * FROM brands WHERE id = ?').get(id)

export function getBrandWithToken(id) {
  const row = getRow(id)
  return row ? { ...toPublicBrand(row), api_token: row.api_token } : null
}

// SQLite has no array type.
const toColumns = value => ({ ...value, main_geos: JSON.stringify(value.main_geos) })

// Takes the value validateBrand returned, never a raw request body.
export function createBrand(value) {
  const info = getDb()
    .prepare(
      `INSERT INTO brands (
         brand, base_url, aff_platform, api_token, main_geos, telegram, financial_email,
         payment_type, currency, company_name, company_address, tax_id
       ) VALUES (
         @brand, @base_url, @aff_platform, @api_token, @main_geos, @telegram, @financial_email,
         @payment_type, @currency, @company_name, @company_address, @tax_id
       )`,
    )
    .run(toColumns(value))
  return toPublicBrand(getRow(info.lastInsertRowid))
}

// Like createBrand, takes a validated value. Returns null when no row has that id.
export function updateBrand(id, value) {
  const info = getDb()
    .prepare(
      `UPDATE brands SET
         brand = @brand, base_url = @base_url, aff_platform = @aff_platform,
         api_token = @api_token, main_geos = @main_geos, telegram = @telegram,
         financial_email = @financial_email, payment_type = @payment_type,
         currency = @currency, company_name = @company_name,
         company_address = @company_address, tax_id = @tax_id,
         updated_at = datetime('now')
       WHERE id = @id`,
    )
    .run({ ...toColumns(value), id })
  return info.changes ? toPublicBrand(getRow(id)) : null
}

// Checks run in form order and stop at the first problem.
export function validateBrand(body) {
  const input = body ?? {}
  const value = {}

  const brand = typeof input.brand === 'string' ? input.brand.trim() : ''
  if (!brand) return { error: 'Brand is required' }
  if (brand.length > MAX_TEXT_LENGTH) {
    return { error: `Brand must be ${MAX_TEXT_LENGTH} characters or fewer` }
  }
  value.brand = brand

  if (isBlank(input.base_url)) return { error: 'Base URL is required' }
  value.base_url = normalizeLink(input.base_url)
  if (!value.base_url) return { error: 'Base URL is not a valid link' }

  for (const [key, label, maxLength] of [
    ['aff_platform', 'Aff Platform', MAX_TEXT_LENGTH],
    ['api_token', 'API Token', MAX_TOKEN_LENGTH],
  ]) {
    value[key] = optionalText(input[key], maxLength)
    if (value[key] === undefined) return { error: `${label} is not valid` }
  }

  const geos = input.main_geos
  if (!Array.isArray(geos) || geos.length === 0) return { error: 'Choose at least one main GEO' }
  if (!geos.every(code => countries.has(code))) {
    return { error: 'Main GEOs contains an unknown country' }
  }
  value.main_geos = [...new Set(geos)]

  value.telegram = optionalText(input.telegram, MAX_TEXT_LENGTH)
  if (value.telegram === undefined) return { error: 'Telegram is not valid' }

  value.financial_email = optionalText(input.financial_email, MAX_EMAIL_LENGTH)
  if (value.financial_email === undefined || (value.financial_email && !EMAIL.test(value.financial_email))) {
    return { error: 'Financial Email is not valid' }
  }

  if (!PAYMENT_TYPES.some(option => option.value === input.payment_type)) {
    return { error: 'Choose a payment type' }
  }
  value.payment_type = input.payment_type

  if (!BRAND_CURRENCIES.some(option => option.value === input.currency)) {
    return { error: 'Choose a currency' }
  }
  value.currency = input.currency

  for (const [key, label, maxLength] of [
    ['company_name', 'Company Name', MAX_TEXT_LENGTH],
    ['company_address', 'Company Address', MAX_ADDRESS_LENGTH],
    ['tax_id', 'Tax ID', MAX_TEXT_LENGTH],
  ]) {
    value[key] = optionalText(input[key], maxLength)
    if (value[key] === undefined) {
      return { error: `${label} must be text of ${maxLength} characters or fewer` }
    }
  }

  return { value }
}
