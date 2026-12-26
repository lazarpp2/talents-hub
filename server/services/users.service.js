import { createHash, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { getDb } from '../db/database.js'

const BCRYPT_ROUNDS = 12
const MIN_SETUP_CODE_LENGTH = 16

// Compared against when there is no usable hash, so a failed login takes as long
// for an unknown account as for a real one.
export const DUMMY_HASH = bcrypt.hashSync('timing-only', BCRYPT_ROUNDS)

// Raw row, password_hash included. Routes return users through toPublicUser.
export function findUserByEmail(email) {
  return getDb().prepare('SELECT * FROM users WHERE email = ?').get(email)
}

export function getUserById(id) {
  return getDb().prepare('SELECT * FROM users WHERE id = ?').get(id)
}

// Never add password_hash here, and never spread the raw row.
export function toPublicUser(row) {
  if (!row) return null
  return { id: row.id, email: row.email, role: row.role, created_at: row.created_at }
}

export function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim()
  if (!email) return
  getDb()
    .prepare("INSERT INTO users (email, role, password_hash) SELECT ?, 'admin', NULL WHERE NOT EXISTS (SELECT 1 FROM users)")
    .run(email)
}

const sha256 = value => createHash('sha256').update(value).digest()

export function isValidSetupCode(user, code) {
  if (!user || user.password_hash !== null || typeof code !== 'string') return false
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  if (!adminEmail || user.email.toLowerCase() !== adminEmail) return false
  const expected = process.env.ADMIN_SETUP_CODE?.trim() ?? ''
  if (expected.length < MIN_SETUP_CODE_LENGTH) return false
  // Digests are always the same length, which timingSafeEqual requires.
  return timingSafeEqual(sha256(code.trim()), sha256(expected))
}

export async function setInitialPassword(id, password, inviteHash = null) {
  const hash = await bcrypt.hash(password, BCRYPT_ROUNDS)
  // "password_hash IS NULL" is what makes setup single-use. Choosing a password also uses up
  // the invite. "invite_token_hash IS ?" refuses if the invite changed since it was checked.
  const info = getDb()
    .prepare(
      `UPDATE users SET password_hash = ?, invite_token_hash = NULL, invite_expires_at = NULL,
         updated_at = datetime('now')
       WHERE id = ? AND password_hash IS NULL AND invite_token_hash IS ?`,
    )
    .run(hash, id, inviteHash)
  return info.changes === 1
}
