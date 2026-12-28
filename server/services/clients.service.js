import { getDb } from '../db/database.js'
import {
  DEAL_MODELS,
  CLIENT_TYPES,
  PAYMENT_TYPES,
  CLIENT_STATUSES,
} from '../../shared/clientOptions.js'
import { COUNTRY_CODES } from '../../shared/countries.js'
import { isBlank, normalizeLink } from './links.js'
import { optionalText } from './text.js'

const MAX_TEXT_LENGTH = 100
const MAX_REASON_LENGTH = 500

const countries = new Set(COUNTRY_CODES)

export function toPublicClient(row) {
  if (!row) return null
  return {
    id: row.id,
    username: row.username,
    streamer: row.streamer,
    telegram_contact: row.telegram_contact,
    channel_url: row.channel_url,
    instagram_url: row.instagram_url,
    discord_url: row.discord_url,
    telegram_url: row.telegram_url,
    deal_model: row.deal_model,
    type: row.type,
    crypto_brands: Boolean(row.crypto_brands),
    payment_type: row.payment_type,
    main_geo: row.main_geo,
    other_geos: JSON.parse(row.other_geos),
    status: row.status,
    status_reason: row.status_reason || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export function listClients() {
  return getDb().prepare('SELECT * FROM clients ORDER BY id DESC').all().map(toPublicClient)
}

// SQLite has no boolean or array type.
const toColumns = value => ({
  ...value,
  crypto_brands: value.crypto_brands ? 1 : 0,
  other_geos: JSON.stringify(value.other_geos),
})

export function getClient(id) {
  return toPublicClient(getDb().prepare('SELECT * FROM clients WHERE id = ?').get(id))
}

const comparable = text => text.trim().normalize('NFC').toLowerCase()

// Takes a validated value, and the id of the client being edited (none when adding).
// Compared here, not in SQL: SQLite's NOCASE and lower() only ignore the case of ASCII letters.
export function findClientConflict(value, id) {
  const others = getDb()
    .prepare('SELECT id, username, streamer FROM clients')
    .all()
    .filter(row => row.id !== id)
  const taken = key => others.some(row => comparable(row[key]) === comparable(value[key]))
  if (taken('username')) return 'This username is already used by another client'
  if (taken('streamer')) return 'This streamer is already used by another client'
  return null
}

// Takes the value validateClient returned, never a raw request body.
export function createClient(value) {
  const db = getDb()
  const info = db
    .prepare(
      `INSERT INTO clients (
         username, streamer, telegram_contact, channel_url, instagram_url, discord_url,
         telegram_url, deal_model, type, crypto_brands, payment_type, main_geo, other_geos
       ) VALUES (
         @username, @streamer, @telegram_contact, @channel_url, @instagram_url, @discord_url,
         @telegram_url, @deal_model, @type, @crypto_brands, @payment_type, @main_geo, @other_geos
       )`,
    )
    .run(toColumns(value))
  return getClient(info.lastInsertRowid)
}

// Like createClient, takes a validated value. Returns null when no row has that id.
export function updateClient(id, value) {
  const info = getDb()
    .prepare(
      `UPDATE clients SET
         username = @username, streamer = @streamer, telegram_contact = @telegram_contact,
         channel_url = @channel_url, instagram_url = @instagram_url, discord_url = @discord_url,
         telegram_url = @telegram_url, deal_model = @deal_model, type = @type,
         crypto_brands = @crypto_brands, payment_type = @payment_type, main_geo = @main_geo,
         other_geos = @other_geos, updated_at = datetime('now')
       WHERE id = @id`,
    )
    .run({ ...toColumns(value), id })
  return info.changes ? getClient(id) : null
}

// Takes the value validateClientStatus returned. Returns null when no row has that id.
export function updateClientStatus(id, value) {
  const info = getDb()
    .prepare(
      `UPDATE clients SET
         status = @status, status_reason = @status_reason, updated_at = datetime('now')
       WHERE id = @id`,
    )
    .run({ ...value, id })
  return info.changes ? getClient(id) : null
}

export function deleteClient(id) {
  return getDb().prepare('DELETE FROM clients WHERE id = ?').run(id).changes > 0
}

// Checks run in form order and stop at the first problem.
export function validateClient(body) {
  const input = body ?? {}
  const value = {}

  for (const [key, label] of [['username', 'Username'], ['streamer', 'Streamer']]) {
    const text = typeof input[key] === 'string' ? input[key].trim() : ''
    if (!text) return { error: `${label} is required` }
    if (text.length > MAX_TEXT_LENGTH) {
      return { error: `${label} must be ${MAX_TEXT_LENGTH} characters or fewer` }
    }
    value[key] = text
  }

  const contact = input.telegram_contact ?? ''
  if (typeof contact !== 'string' || contact.trim().length > MAX_TEXT_LENGTH) {
    return { error: 'Telegram Contact is not valid' }
  }
  value.telegram_contact = contact.trim() || null

  for (const [key, label, required] of [
    ['channel_url', 'Link to Channel', true],
    ['instagram_url', 'Link to Instagram', false],
    ['discord_url', 'Link to Discord', false],
    ['telegram_url', 'Link to Telegram', false],
  ]) {
    if (isBlank(input[key])) {
      if (required) return { error: `${label} is required` }
      value[key] = null
      continue
    }
    value[key] = normalizeLink(input[key])
    if (!value[key]) return { error: `${label} is not a valid link` }
  }

  for (const [key, options, error] of [
    ['deal_model', DEAL_MODELS, 'Choose a deal model'],
    ['type', CLIENT_TYPES, 'Choose a type'],
    ['payment_type', PAYMENT_TYPES, 'Choose a payment type'],
  ]) {
    if (!options.some(option => option.value === input[key])) return { error }
    value[key] = input[key]
  }

  if (typeof input.crypto_brands !== 'boolean') return { error: 'Choose Yes or No for Crypto Brands' }
  value.crypto_brands = input.crypto_brands

  if (!countries.has(input.main_geo)) return { error: 'Choose a main GEO' }
  value.main_geo = input.main_geo

  const others = input.other_geos === undefined ? [] : input.other_geos
  if (!Array.isArray(others) || !others.every(code => countries.has(code))) {
    return { error: 'Other GEOs contains an unknown country' }
  }
  value.other_geos = [...new Set(others)].filter(code => code !== value.main_geo)

  return { value }
}

export function validateClientStatus(body) {
  const input = body ?? {}
  const { status } = input
  if (!CLIENT_STATUSES.some(option => option.value === status)) {
    return { error: 'Choose Client, Stopped or Fraud' }
  }
  // A client in good standing has no reason, whatever was sent.
  if (status === 'client') return { value: { status, status_reason: null } }

  const reason = optionalText(input.reason, MAX_REASON_LENGTH)
  if (reason === undefined) return { error: `Reason must be ${MAX_REASON_LENGTH} characters or fewer` }
  if (reason === null) return { error: 'Reason is required' }
  return { value: { status, status_reason: reason } }
}
