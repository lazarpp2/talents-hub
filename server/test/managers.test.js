import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-managers-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

// The users table as it was before the name and invite columns, with its admin. It has to
// exist before the first getDb() call, so that call runs the migration on it.
const oldDb = new Database(process.env.DB_PATH)
oldDb.exec(`
  CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT COLLATE NOCASE NOT NULL UNIQUE,
    password_hash TEXT,
    role          TEXT NOT NULL DEFAULT 'admin',
    active        INTEGER NOT NULL DEFAULT 1,
    created_at    TEXT DEFAULT (datetime('now')),
    updated_at    TEXT DEFAULT (datetime('now'))
  )
`)
oldDb.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run('admin@example.com', 'x')
oldDb.close()

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')
const { hashInviteToken } = await import('../services/managers.service.js')
const { setInitialPassword } = await import('../services/users.service.js')

const ADMIN_ID = 1

let server
let baseUrl

const cookieFor = userId =>
  `token=${jwt.sign({ userId, purpose: 'session' }, process.env.JWT_SECRET, { algorithm: 'HS256' })}`

before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  baseUrl = `http://127.0.0.1:${server.address().port}/api/managers`
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

// userId null sends no cookie.
async function call(method, route = '', { body, userId = ADMIN_ID } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (userId !== null) headers.cookie = cookieFor(userId)
  const res = await fetch(`${baseUrl}${route}`, { method, headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  assert.doesNotMatch(text, /password_hash|invite_token_hash/)
  return { status: res.status, body: JSON.parse(text) }
}

let counter = 0

async function invite(overrides) {
  counter += 1
  const body = { name: 'Sam', email: `manager${counter}@example.com`, ...overrides }
  const res = await call('POST', '', { body })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  return res.body.data
}

const row = id => getDb().prepare('SELECT * FROM users WHERE id = ?').get(id)

const expire = id =>
  getDb().prepare("UPDATE users SET invite_expires_at = datetime('now', '-1 minute') WHERE id = ?").run(id)

test('the migration keeps the existing row and adds the three columns', () => {
  const columns = getDb().pragma('table_info(users)').map(column => column.name)
  for (const column of ['name', 'invite_token_hash', 'invite_expires_at']) {
    assert.ok(columns.includes(column), column)
  }
  const admin = row(ADMIN_ID)
  assert.equal(admin.email, 'admin@example.com')
  assert.equal(admin.password_hash, 'x')
  assert.equal(admin.name, null)
})

test('every route returns 401 without a cookie and 403 for a manager', async () => {
  const { manager } = await invite()
  const routes = [
    ['GET', ''],
    ['POST', '', { name: 'New', email: 'new@example.com' }],
    ['POST', `/${manager.id}/invite`],
    ['DELETE', `/${manager.id}`],
  ]
  const before = getDb().prepare('SELECT * FROM users ORDER BY id').all()
  for (const [method, route, body] of routes) {
    const anonymous = await call(method, route, { body, userId: null })
    assert.equal(anonymous.status, 401, `${method} ${route}`)
    assert.equal(anonymous.body.data, null)

    const forbidden = await call(method, route, { body, userId: manager.id })
    assert.equal(forbidden.status, 403, `${method} ${route}`)
    assert.deepEqual(forbidden.body, { data: null, error: 'Only an admin can do this.' })
  }
  assert.deepEqual(getDb().prepare('SELECT * FROM users ORDER BY id').all(), before)
})

test('creating returns a token, and only its hash is stored', async () => {
  const { manager, invite_token } = await invite({ name: '  Alex  ', email: '  alex@example.com  ' })
  assert.deepEqual(Object.keys(manager), ['id', 'name', 'email', 'status', 'invite_expires_at', 'created_at'])
  assert.equal(manager.name, 'Alex')
  assert.equal(manager.email, 'alex@example.com')
  assert.equal(manager.status, 'invited')
  assert.match(invite_token, /^[A-Za-z0-9_-]{43}$/)

  const stored = row(manager.id)
  assert.equal(stored.role, 'manager')
  assert.equal(stored.active, 1)
  assert.equal(stored.password_hash, null)
  assert.equal(stored.invite_token_hash, hashInviteToken(invite_token))
  assert.ok(!Object.values(stored).includes(invite_token))
  const days = getDb()
    .prepare("SELECT julianday(?) - julianday('now') AS days")
    .get(stored.invite_expires_at).days
  assert.ok(days > 6.99 && days <= 7, String(days))
})

test('each validation error returns 400', async () => {
  const good = { name: 'Sam', email: 'sam@example.com' }
  for (const [overrides, error] of [
    [{ name: undefined }, 'Name is required'],
    [{ name: '   ' }, 'Name is required'],
    [{ name: 5 }, 'Name is required'],
    [{ name: 'a'.repeat(101) }, 'Name must be 100 characters or fewer'],
    [{ email: undefined }, 'Email is required'],
    [{ email: ' ' }, 'Email is required'],
    [{ email: 5 }, 'Email is required'],
    [{ email: 'sam' }, 'Email is not valid'],
    [{ email: 'sam@example' }, 'Email is not valid'],
    [{ email: `${'a'.repeat(250)}@x.io` }, 'Email is not valid'],
    [{ name: '', email: '' }, 'Name is required'],
  ]) {
    const res = await call('POST', '', { body: { ...good, ...overrides } })
    assert.equal(res.status, 400, JSON.stringify(overrides))
    assert.deepEqual(res.body, { data: null, error })
  }
})

test('an email that already has an account returns 409', async () => {
  await invite({ email: 'taken@example.com' })
  for (const email of ['TAKEN@Example.com', 'Admin@Example.com']) {
    const res = await call('POST', '', { body: { name: 'Sam', email } })
    assert.equal(res.status, 409, email)
    assert.deepEqual(res.body, { data: null, error: 'This email already has an account' })
  }
})

test('the list is newest first, without the admin, with each status', async () => {
  const active = (await invite()).manager
  const expired = (await invite()).manager
  const invited = (await invite()).manager
  assert.ok(await setInitialPassword(active.id, 'a long enough password', row(active.id).invite_token_hash))
  expire(expired.id)

  const res = await call('GET')
  assert.equal(res.status, 200)
  const ids = res.body.data.map(manager => manager.id)
  assert.deepEqual(ids, [...ids].sort((a, b) => b - a))
  assert.ok(!ids.includes(ADMIN_ID))
  assert.deepEqual(ids.slice(0, 3), [invited.id, expired.id, active.id])
  assert.deepEqual(res.body.data.slice(0, 3).map(manager => manager.status), ['invited', 'expired', 'active'])

  // Choosing a password used up the invite.
  assert.equal(row(active.id).invite_token_hash, null)
  assert.equal(row(active.id).invite_expires_at, null)
})

test('renewing replaces the stored hash and revives an expired invite', async () => {
  const { manager, invite_token } = await invite()
  expire(manager.id)

  const res = await call('POST', `/${manager.id}/invite`)
  assert.equal(res.status, 200)
  assert.equal(res.body.data.manager.status, 'invited')
  assert.notEqual(res.body.data.invite_token, invite_token)
  assert.equal(row(manager.id).invite_token_hash, hashInviteToken(res.body.data.invite_token))
})

test('renewing an active manager returns 409, and an unknown id or the admin 404', async () => {
  const { manager } = await invite()
  await setInitialPassword(manager.id, 'a long enough password', row(manager.id).invite_token_hash)
  const res = await call('POST', `/${manager.id}/invite`)
  assert.equal(res.status, 409)
  assert.deepEqual(res.body, { data: null, error: 'This manager has already set a password' })
  assert.equal(row(manager.id).invite_token_hash, null)

  for (const id of [999999, 'abc', ADMIN_ID]) {
    const missing = await call('POST', `/${id}/invite`)
    assert.equal(missing.status, 404, String(id))
    assert.deepEqual(missing.body, { data: null, error: 'Manager not found' })
  }
})

test('a deleted manager can be invited again', async () => {
  const { manager } = await invite({ email: 'again@example.com' })
  const res = await call('DELETE', `/${manager.id}`)
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: { id: manager.id }, error: null })
  assert.equal(row(manager.id), undefined)
  assert.equal((await call('DELETE', `/${manager.id}`)).status, 404)
  await invite({ email: 'again@example.com' })
})

test('deleting the admin or a non-numeric id returns 404', async () => {
  for (const id of [ADMIN_ID, 'abc']) {
    const res = await call('DELETE', `/${id}`)
    assert.equal(res.status, 404, String(id))
    assert.deepEqual(res.body, { data: null, error: 'Manager not found' })
  }
  assert.equal(row(ADMIN_ID).email, 'admin@example.com')
})
