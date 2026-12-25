import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const JWT_SECRET = 'test-secret'
const EXPIRED = 'Your session has expired. Sign in again.'

// Set before anything from the server is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-middleware-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET,
})

const { default: express } = await import('express')
const { default: cookieParser } = await import('cookie-parser')
const { default: jwt } = await import('jsonwebtoken')
const { requireAuth } = await import('../middleware/auth.js')
const { getDb } = await import('../db/database.js')

const app = express()
app.use(cookieParser())
app.get('/private', requireAuth, (req, res) => res.json({ data: req.user, error: null }))

let server
let url
let activeId
let inactiveId

const insertUser = (email, active) =>
  getDb()
    .prepare('INSERT INTO users (email, password_hash, active) VALUES (?, ?, ?)')
    .run(email, 'not-a-real-hash', active).lastInsertRowid

before(async () => {
  activeId = insertUser('active@example.com', 1)
  inactiveId = insertUser('inactive@example.com', 0)
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  url = `http://127.0.0.1:${server.address().port}/private`
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

const sign = (userId, purpose = 'session', expiresIn = 60) =>
  jwt.sign({ userId, purpose }, JWT_SECRET, { algorithm: 'HS256', expiresIn })

async function get(token) {
  const res = await fetch(url, { headers: token ? { cookie: `token=${token}` } : {} })
  return { status: res.status, body: await res.json() }
}

async function assertRejected(token) {
  const res = await get(token)
  assert.equal(res.status, 401)
  assert.deepEqual(res.body, { data: null, error: EXPIRED })
}

test('no cookie returns 401', async () => {
  await assertRejected()
})

test('a valid session token returns the public user', async () => {
  const res = await get(sign(activeId))
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)
  assert.deepEqual(Object.keys(res.body.data).sort(), ['created_at', 'email', 'id', 'role'])
  assert.equal(res.body.data.id, activeId)
})

test('a setup token returns 401', async () => {
  await assertRejected(sign(activeId, 'setup'))
})

test('an expired token returns 401', async () => {
  await assertRejected(sign(activeId, 'session', -60))
})

test('a token for an inactive user returns 401', async () => {
  await assertRejected(sign(inactiveId))
})
