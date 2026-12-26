import { createHash, randomBytes } from 'node:crypto'
import { getDb } from '../db/database.js'

const MAX_NAME_LENGTH = 100
const MAX_EMAIL_LENGTH = 254
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const INVITE_LIFETIME = '+7 days'

// Only this digest is stored, so the database cannot be used to redeem an invite.
export function hashInviteToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function newInvite() {
  const token = randomBytes(32).toString('base64url')
  return { token, hash: hashInviteToken(token) }
}

// Never add password_hash or invite_token_hash here, and never spread the raw row.
export function toPublicManager(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    status: row.status,
    invite_expires_at: row.invite_expires_at,
    created_at: row.created_at,
  }
}

// status is not stored. SQLite compares the expiry, which is in its own datetime format.
const SELECT_MANAGERS = `
  SELECT id, name, email, invite_expires_at, created_at,
    CASE
      WHEN password_hash IS NOT NULL THEN 'active'
      WHEN invite_expires_at > datetime('now') THEN 'invited'
      ELSE 'expired'
    END AS status
  FROM users
  WHERE role = 'manager'
`

export function listManagers() {
  return getDb().prepare(`${SELECT_MANAGERS} ORDER BY id DESC`).all().map(toPublicManager)
}

export function getManager(id) {
  return toPublicManager(getDb().prepare(`${SELECT_MANAGERS} AND id = ?`).get(id))
}

// Raw row, or null unless the token and the email both belong to one open invite. The email
// column is NOCASE, so case is ignored.
export function findInvitedUser(token, email) {
  const row = getDb()
    .prepare(
      `SELECT * FROM users
       WHERE invite_token_hash = ? AND email = ? AND role = 'manager' AND active = 1
         AND password_hash IS NULL AND invite_expires_at > datetime('now')`,
    )
    .get(hashInviteToken(token), email.trim())
  return row ?? null
}

// Takes the value validateManager returned, never a raw request body.
export function createManager({ name, email }) {
  const { token, hash } = newInvite()
  const info = getDb()
    .prepare(
      `INSERT INTO users (name, email, role, active, password_hash, invite_token_hash, invite_expires_at)
       VALUES (?, ?, 'manager', 1, NULL, ?, datetime('now', ?))`,
    )
    .run(name, email, hash, INVITE_LIFETIME)
  return { manager: getManager(info.lastInsertRowid), invite_token: token }
}

// Replacing the hash is what stops the previous link. Returns null when no row changed.
export function renewInvite(id) {
  const { token, hash } = newInvite()
  const info = getDb()
    .prepare(
      `UPDATE users SET invite_token_hash = ?, invite_expires_at = datetime('now', ?),
         updated_at = datetime('now')
       WHERE id = ? AND role = 'manager' AND password_hash IS NULL`,
    )
    .run(hash, INVITE_LIFETIME, id)
  return info.changes ? { manager: getManager(id), invite_token: token } : null
}

export function deleteManager(id) {
  return getDb().prepare("DELETE FROM users WHERE id = ? AND role = 'manager'").run(id).changes > 0
}

// Checks run in form order and stop at the first problem.
export function validateManager(body) {
  const input = body ?? {}

  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name) return { error: 'Name is required' }
  if (name.length > MAX_NAME_LENGTH) {
    return { error: `Name must be ${MAX_NAME_LENGTH} characters or fewer` }
  }

  const email = typeof input.email === 'string' ? input.email.trim() : ''
  if (!email) return { error: 'Email is required' }
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL.test(email)) return { error: 'Email is not valid' }

  return { value: { name, email } }
}
