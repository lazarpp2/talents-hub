import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-aff-platforms-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')

let server
let baseUrl
let adminId
let managerId

const cookieFor = userId =>
  `token=${jwt.sign({ userId, purpose: 'session' }, process.env.JWT_SECRET, { algorithm: 'HS256' })}`

before(async () => {
  const insert = getDb().prepare('INSERT INTO users (email, role) VALUES (?, ?)')
  adminId = Number(insert.run('admin@example.com', 'admin').lastInsertRowid)
  managerId = Number(insert.run('manager@example.com', 'manager').lastInsertRowid)

  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  baseUrl = `http://127.0.0.1:${server.address().port}/api/aff-platforms`
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

// userId null sends no cookie.
async function call(method, route = '', { body, userId = adminId } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (userId !== null) headers.cookie = cookieFor(userId)
  const res = await fetch(`${baseUrl}${route}`, { method, headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  return { status: res.status, body: JSON.parse(text) }
}

const rows = () => getDb().prepare('SELECT * FROM aff_platforms ORDER BY id').all()

const good = { name: 'Affilka', api_docs_url: 'https://docs.example.com/api' }

test('GET and POST return 401 without a cookie', async () => {
  const before = rows()
  for (const [method, body] of [['GET'], ['POST', good]]) {
    const res = await call(method, '', { body, userId: null })
    assert.equal(res.status, 401, method)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual(rows(), before)
})

test('a manager can list the platforms but not add one', async () => {
  const created = await call('POST', '', { body: good })
  assert.equal(created.status, 201)

  const list = await call('GET', '', { userId: managerId })
  assert.equal(list.status, 200)
  assert.deepEqual(list.body, { data: [created.body.data], error: null })

  const before = rows()
  const forbidden = await call('POST', '', { body: good, userId: managerId })
  assert.equal(forbidden.status, 403)
  assert.deepEqual(forbidden.body, { data: null, error: 'Only an admin can do this.' })
  assert.deepEqual(rows(), before)
})

test('creating trims the name, completes the link and returns the public keys', async () => {
  const res = await call('POST', '', {
    body: { name: '  Affilka  ', api_docs_url: 'docs.example.com/api' },
  })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  assert.equal(res.body.error, null)
  assert.deepEqual(Object.keys(res.body.data), ['id', 'name', 'api_docs_url', 'created_at', 'updated_at'])
  assert.equal(res.body.data.name, 'Affilka')
  assert.equal(res.body.data.api_docs_url, 'https://docs.example.com/api')
})

test('each validation error returns 400', async () => {
  const before = rows()
  for (const [overrides, error] of [
    [{ name: undefined }, 'Name is required'],
    [{ name: '   ' }, 'Name is required'],
    [{ name: 5 }, 'Name is required'],
    [{ name: 'a'.repeat(101) }, 'Name must be 100 characters or fewer'],
    [{ api_docs_url: undefined }, 'API Documentation is required'],
    [{ api_docs_url: null }, 'API Documentation is required'],
    [{ api_docs_url: '   ' }, 'API Documentation is required'],
    [{ api_docs_url: 5 }, 'API Documentation is not a valid link'],
    [{ api_docs_url: 'javascript:alert(1)' }, 'API Documentation is not a valid link'],
    [{ api_docs_url: 'not a link' }, 'API Documentation is not a valid link'],
    [{ name: '', api_docs_url: '' }, 'Name is required'],
  ]) {
    const res = await call('POST', '', { body: { ...good, ...overrides } })
    assert.equal(res.status, 400, JSON.stringify(overrides))
    assert.deepEqual(res.body, { data: null, error })
  }

  const empty = await call('POST')
  assert.equal(empty.status, 400)
  assert.deepEqual(empty.body, { data: null, error: 'Name is required' })
  assert.deepEqual(rows(), before)
})

test('the list is newest first, and two platforms may have the same name', async () => {
  const first = await call('POST', '', { body: good })
  const second = await call('POST', '', { body: good })
  assert.equal(first.status, 201)
  assert.equal(second.status, 201)

  const res = await call('GET')
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)
  const ids = res.body.data.map(platform => platform.id)
  assert.deepEqual(ids, [...ids].sort((a, b) => b - a))
  assert.deepEqual(ids.slice(0, 2), [second.body.data.id, first.body.data.id])
  assert.deepEqual(res.body.data.slice(0, 2).map(platform => platform.name), ['Affilka', 'Affilka'])
})
