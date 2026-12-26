import { getDb } from '../db/database.js'
import { isBlank, normalizeLink } from './links.js'

const MAX_NAME_LENGTH = 100

export function toPublicAffPlatform(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    api_docs_url: row.api_docs_url,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

export function listAffPlatforms() {
  return getDb().prepare('SELECT * FROM aff_platforms ORDER BY id DESC').all().map(toPublicAffPlatform)
}

function getAffPlatform(id) {
  return toPublicAffPlatform(getDb().prepare('SELECT * FROM aff_platforms WHERE id = ?').get(id))
}

// Takes the value validateAffPlatform returned, never a raw request body.
export function createAffPlatform(value) {
  const info = getDb()
    .prepare('INSERT INTO aff_platforms (name, api_docs_url) VALUES (@name, @api_docs_url)')
    .run(value)
  return getAffPlatform(info.lastInsertRowid)
}

// Checks run in form order and stop at the first problem.
export function validateAffPlatform(body) {
  const input = body ?? {}

  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) return { error: 'Name is required' }
  if (name.length > MAX_NAME_LENGTH) {
    return { error: `Name must be ${MAX_NAME_LENGTH} characters or fewer` }
  }

  if (isBlank(input.api_docs_url)) return { error: 'API Documentation is required' }
  const apiDocsUrl = normalizeLink(input.api_docs_url)
  if (!apiDocsUrl) return { error: 'API Documentation is not a valid link' }

  return { value: { name, api_docs_url: apiDocsUrl } }
}
