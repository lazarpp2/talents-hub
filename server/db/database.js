import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'

const DEFAULT_DB_PATH = fileURLToPath(new URL('../../data/talents.db', import.meta.url))

let db

export function getDb() {
  if (!db) {
    // Read here, not at module load, so tests can set DB_PATH first.
    const dbPath = process.env.DB_PATH || DEFAULT_DB_PATH
    mkdirSync(path.dirname(dbPath), { recursive: true })
    db = new Database(dbPath)
    db.pragma('journal_mode = WAL')
    // A NULL password_hash means the account has not finished first-login setup.
    // NOCASE: addresses differing only in case are the same account.
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        email         TEXT COLLATE NOCASE NOT NULL UNIQUE,
        password_hash TEXT,
        role          TEXT NOT NULL DEFAULT 'admin',
        active        INTEGER NOT NULL DEFAULT 1,
        created_at    TEXT DEFAULT (datetime('now')),
        updated_at    TEXT DEFAULT (datetime('now'))
      )
    `)
  }
  return db
}
