import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-brands-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

// The brands table as it was before any added column, with one brand. It has to exist before the first
// getDb() call, so that call runs the migration on it.
const oldDb = new Database(process.env.DB_PATH)
oldDb.exec(`
  CREATE TABLE brands (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    brand           TEXT NOT NULL,
    base_url        TEXT NOT NULL,
    aff_platform    TEXT,
    api_token       TEXT,
    main_geos       TEXT NOT NULL,
    telegram        TEXT,
    financial_email TEXT,
    payment_type    TEXT NOT NULL,
    created_at      TEXT DEFAULT (datetime('now')),
    updated_at      TEXT DEFAULT (datetime('now'))
  )
`)
oldDb
  .prepare('INSERT INTO brands (brand, base_url, main_geos, payment_type) VALUES (?, ?, ?, ?)')
  .run('Old', 'https://old.example.com/', '["US"]', 'crypto')
oldDb.close()

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')

const REQUIRED = {
  brand: 'Acme',
  base_url: 'https://acme.example.com/',
  main_geos: ['US'],
  payment_type: 'bank',
  currency: 'USD',
}

const FULL = {
  ...REQUIRED,
  aff_platform: 'Affilka',
  api_token: 'test-token',
  main_geos: ['CA', 'GB'],
  telegram: '@acme',
  financial_email: 'finance@example.com',
  currency: 'EUR',
  company_name: 'Acme Ltd',
  company_address: '1 Main Street, Valletta',
  tax_id: 'MT12345678',
}

let server
let baseUrl
let cookie

before(async () => {
  const { lastInsertRowid } = getDb()
    .prepare('INSERT INTO users (email) VALUES (?)')
    .run('admin@example.com')
  const token = jwt.sign({ userId: lastInsertRowid, purpose: 'session' }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
  })
  cookie = `token=${token}`
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  baseUrl = `http://127.0.0.1:${server.address().port}/api/brands`
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

async function call(method, { body, auth = true, id } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (auth) headers.cookie = cookie
  const url = id === undefined ? baseUrl : `${baseUrl}/${id}`
  const res = await fetch(url, { method, headers, body: body && JSON.stringify(body) })
  return { status: res.status, headers: res.headers, body: await res.json() }
}

const create = overrides => call('POST', { body: { ...REQUIRED, ...overrides } })

async function assertRejected(overrides, error) {
  const res = await create(overrides)
  assert.equal(res.status, 400, JSON.stringify(overrides))
  assert.deepEqual(res.body, { data: null, error })
}

const allRows = () => getDb().prepare('SELECT * FROM brands ORDER BY id').all()

const NOT_FOUND = { data: null, error: 'Brand not found' }

test('an existing brands table gains the new columns as null and keeps its rows', async () => {
  const columns = getDb().pragma('table_info(brands)').map(column => column.name)
  const added = ['currency', 'company_name', 'company_address', 'tax_id']
  for (const column of added) assert.ok(columns.includes(column), column)

  const [row, ...rest] = allRows()
  assert.equal(rest.length, 0)
  assert.equal(row.brand, 'Old')
  assert.equal(row.base_url, 'https://old.example.com/')
  assert.equal(row.main_geos, '["US"]')
  assert.equal(row.payment_type, 'crypto')
  for (const column of added) assert.equal(row[column], null, column)

  const res = await call('GET')
  assert.equal(res.status, 200)
  for (const column of added) assert.equal(res.body.data[0][column], null, column)
  getDb().prepare('DELETE FROM brands').run()
})

test('every route without a cookie returns 401 and changes nothing', async () => {
  const { data } = (await create({ api_token: 'test-token' })).body
  const before = allRows()
  for (const res of [
    await call('GET', { auth: false }),
    await call('GET', { id: data.id, auth: false }),
    await call('POST', { body: REQUIRED, auth: false }),
    await call('PUT', { id: data.id, body: { ...REQUIRED, brand: 'intruder' }, auth: false }),
  ]) {
    assert.equal(res.status, 401)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual(allRows(), before)
  getDb().prepare('DELETE FROM brands').run()
})

test('GET with no brands returns an empty list', async () => {
  const res = await call('GET')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: [], error: null })
})

test('a full POST returns every field except api_token, which only GET /:id gives', async () => {
  const res = await call('POST', { body: FULL })
  assert.equal(res.status, 201)
  assert.equal(res.body.error, null)

  const { id, created_at, updated_at, ...fields } = res.body.data
  const { api_token, ...expected } = FULL
  assert.deepEqual(fields, expected)
  assert.ok(id && created_at && updated_at)

  const list = await call('GET')
  assert.deepEqual(list.body.data, [res.body.data])
  assert.ok(!('api_token' in list.body.data[0]))

  const one = await call('GET', { id })
  assert.equal(one.status, 200)
  assert.equal(one.headers.get('cache-control'), 'no-store')
  assert.deepEqual(one.body, { data: { ...res.body.data, api_token }, error: null })
})

test('a newer brand is listed first', async () => {
  const res = await create({ brand: 'second' })
  const list = await call('GET')
  assert.equal(list.body.data.length, 2)
  assert.deepEqual(list.body.data[0], res.body.data)
})

test('only the required fields gives null optionals', async () => {
  const { status, body } = await create({ telegram: '  ', aff_platform: '', company_name: '  ' })
  assert.equal(status, 201)
  const { data } = (await call('GET', { id: body.data.id })).body
  for (const key of [
    'aff_platform',
    'api_token',
    'telegram',
    'financial_email',
    'company_name',
    'company_address',
    'tax_id',
  ]) {
    assert.equal(data[key], null, key)
  }
})

test('base_url without a scheme gets https://, and javascript: is rejected', async () => {
  const res = await create({ base_url: '  acme.example.com/path ' })
  assert.equal(res.body.data.base_url, 'https://acme.example.com/path')
  await assertRejected({ base_url: 'javascript:alert(1)' }, 'Base URL is not a valid link')
})

test('each missing required field returns its message', async () => {
  const messages = {
    brand: 'Brand is required',
    base_url: 'Base URL is required',
    main_geos: 'Choose at least one main GEO',
    payment_type: 'Choose a payment type',
    currency: 'Choose a currency',
  }
  for (const [key, message] of Object.entries(messages)) {
    await assertRejected({ [key]: undefined }, message)
  }
})

test('invalid values are rejected', async () => {
  await assertRejected({ brand: 'a'.repeat(101) }, 'Brand must be 100 characters or fewer')
  await assertRejected({ api_token: 'a'.repeat(2001) }, 'API Token is not valid')
  await assertRejected({ api_token: 5 }, 'API Token is not valid')
  await assertRejected({ financial_email: 'nope' }, 'Financial Email is not valid')
  await assertRejected({ payment_type: 'cash' }, 'Choose a payment type')
  await assertRejected({ currency: 'GBP' }, 'Choose a currency')
  await assertRejected({ currency: 'usd' }, 'Choose a currency')
  await assertRejected({ main_geos: [] }, 'Choose at least one main GEO')
  await assertRejected({ main_geos: 'FR' }, 'Choose at least one main GEO')
  await assertRejected({ main_geos: ['XX'] }, 'Main GEOs contains an unknown country')
  for (const [key, label, maxLength] of [
    ['company_name', 'Company Name', 100],
    ['company_address', 'Company Address', 255],
    ['tax_id', 'Tax ID', 100],
  ]) {
    const message = `${label} must be text of ${maxLength} characters or fewer`
    await assertRejected({ [key]: 'a'.repeat(maxLength + 1) }, message)
    await assertRejected({ [key]: 5 }, message)
  }
})

test('duplicate GEOs are dropped and their order kept', async () => {
  const res = await create({ main_geos: ['FR', 'DE', 'FR', 'CA', 'DE'] })
  assert.deepEqual(res.body.data.main_geos, ['FR', 'DE', 'CA'])
})

test('PUT replaces the fields, keeps id and created_at, and changes the token', async () => {
  const { data } = (await create({ api_token: 'old-token' })).body
  // Backdated so a new updated_at is visible within the same second.
  getDb()
    .prepare("UPDATE brands SET created_at = '2020-01-01 00:00:00', updated_at = '2020-01-01 00:00:00' WHERE id = ?")
    .run(data.id)
  const replacement = {
    brand: 'Globex',
    base_url: 'https://globex.example.com/',
    aff_platform: 'Income Access',
    api_token: 'new-token',
    main_geos: ['US', 'FR'],
    telegram: '@globex',
    financial_email: 'money@example.com',
    payment_type: 'bank',
    currency: 'EUR',
    company_name: 'Globex GmbH',
    company_address: '2 Side Street, Berlin',
    tax_id: 'DE123456789',
  }
  const res = await call('PUT', { id: data.id, body: { ...replacement, id: 9999, created_at: 'x' } })
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)

  const { id, created_at, updated_at, ...fields } = res.body.data
  const { api_token, ...expected } = replacement
  assert.deepEqual(fields, expected)
  assert.equal(id, data.id)
  assert.equal(created_at, '2020-01-01 00:00:00')
  assert.notEqual(updated_at, '2020-01-01 00:00:00')
  assert.deepEqual((await call('GET', { id })).body.data, { ...res.body.data, api_token })
})

test('PUT without api_token clears it', async () => {
  const { data } = (await create({ api_token: 'test-token' })).body
  const res = await call('PUT', { id: data.id, body: REQUIRED })
  assert.equal(res.status, 200)
  assert.equal((await call('GET', { id: data.id })).body.data.api_token, null)
})

test('an invalid PUT returns 400 and leaves the row unchanged', async () => {
  const { data } = (await create({ api_token: 'test-token' })).body
  const before = allRows()
  const res = await call('PUT', { id: data.id, body: { ...REQUIRED, base_url: 'javascript:alert(1)' } })
  assert.equal(res.status, 400)
  assert.deepEqual(res.body, { data: null, error: 'Base URL is not a valid link' })
  assert.deepEqual(allRows(), before)
})

test('GET and PUT on an unknown or non-numeric id return 404', async () => {
  const before = allRows()
  for (const id of [999999, 'abc']) {
    for (const res of [await call('GET', { id }), await call('PUT', { id, body: REQUIRED })]) {
      assert.equal(res.status, 404, String(id))
      assert.deepEqual(res.body, NOT_FOUND)
    }
  }
  assert.deepEqual(allRows(), before)
})
