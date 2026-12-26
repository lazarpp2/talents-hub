import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-client-payment-methods-'))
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
let clientId
let otherClientId

const cookieFor = userId =>
  `token=${jwt.sign({ userId, purpose: 'session' }, process.env.JWT_SECRET, { algorithm: 'HS256' })}`

const insertClient = username =>
  Number(
    getDb()
      .prepare(
        `INSERT INTO clients (
           username, streamer, channel_url, deal_model, type, crypto_brands, payment_type, main_geo
         ) VALUES (?, 'Streamer', 'https://example.com/', 'hybrid', 'monthly', 0, 'bank', 'GB')`,
      )
      .run(username).lastInsertRowid,
  )

before(async () => {
  const insert = getDb().prepare('INSERT INTO users (email, role) VALUES (?, ?)')
  adminId = Number(insert.run('admin@example.com', 'admin').lastInsertRowid)
  managerId = Number(insert.run('manager@example.com', 'manager').lastInsertRowid)

  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  baseUrl = `http://127.0.0.1:${server.address().port}/api/clients`
})

beforeEach(() => {
  getDb().exec('DELETE FROM clients')
  clientId = insertClient('first')
  otherClientId = insertClient('second')
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

// userId null sends no cookie.
async function call(method, route, { body, userId = adminId } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (userId !== null) headers.cookie = cookieFor(userId)
  const res = await fetch(`${baseUrl}${route}`, { method, headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  return { status: res.status, headers: res.headers, body: JSON.parse(text) }
}

const methodsOf = (id, rest = '') => `/${id}/payment-methods${rest}`

const rows = () => getDb().prepare('SELECT * FROM client_payment_methods ORDER BY id').all()

const crypto = { currency: 'USDT', wallet: 'TXyz123AbC', network: 'TRC20' }
const bank = {
  company: 'Example Ltd',
  iban: 'GB82WEST12345698765432',
  address: '1 Example Street\nLondon',
  tax_id: 'GB123456789',
}

async function create(type, fields, id = clientId) {
  const res = await call('POST', methodsOf(id), { body: { type, ...fields } })
  assert.equal(res.status, 201, JSON.stringify(res.body))
  assert.equal(res.body.error, null)
  return res.body.data
}

async function list(id = clientId) {
  const res = await call('GET', methodsOf(id))
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)
  return res.body.data
}

test('every route returns 401 without a cookie, writing nothing', async () => {
  const method = await create('crypto', crypto)
  const before = rows()

  for (const [verb, rest, body] of [
    ['GET', ''],
    ['POST', '', { type: 'crypto', ...crypto }],
    ['PUT', `/${method.id}`, { ...crypto, currency: 'BTC' }],
    ['DELETE', `/${method.id}`],
  ]) {
    const res = await call(verb, methodsOf(clientId, rest), { body, userId: null })
    assert.equal(res.status, 401, `${verb} ${rest}`)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual(rows(), before)
})

test('a manager can list, create, update and delete', async () => {
  const userId = managerId

  const created = await call('POST', methodsOf(clientId), { body: { type: 'crypto', ...crypto }, userId })
  assert.equal(created.status, 201)
  const { id } = created.body.data

  const listed = await call('GET', methodsOf(clientId), { userId })
  assert.equal(listed.status, 200)
  assert.deepEqual(listed.body.data, [created.body.data])

  const updated = await call('PUT', methodsOf(clientId, `/${id}`), {
    body: { ...crypto, currency: 'BTC' },
    userId,
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.data.currency, 'BTC')

  const deleted = await call('DELETE', methodsOf(clientId, `/${id}`), { userId })
  assert.equal(deleted.status, 200)
  assert.deepEqual(deleted.body, { data: { id }, error: null })
  assert.deepEqual(rows(), [])
})

test('a client with no methods gets an empty list, which is not cached', async () => {
  const res = await call('GET', methodsOf(clientId))
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.deepEqual(res.body, { data: [], error: null })
})

test('creating trims the values and returns only the fields of its type', async () => {
  const savedCrypto = await create('crypto', {
    currency: '  USDT  ',
    wallet: '  TXyz123AbC  ',
    network: '  TRC20  ',
    iban: bank.iban,
  })
  const { id, created_at, updated_at, ...cryptoFields } = savedCrypto
  assert.ok(Number.isInteger(id) && created_at && updated_at)
  assert.deepEqual(cryptoFields, { client_id: clientId, type: 'crypto', ...crypto })

  const savedBank = await create('bank', {
    company: '  Example Ltd  ',
    iban: '  gb82 west 1234 5698 7654 32  ',
    address: `  ${bank.address}  `,
    tax_id: '  GB123456789  ',
    wallet: 'TXyz123AbC',
  })
  assert.deepEqual(savedBank, {
    id: savedBank.id,
    client_id: clientId,
    type: 'bank',
    ...bank,
    created_at: savedBank.created_at,
    updated_at: savedBank.updated_at,
  })

  // The fields of the other type are not stored either.
  const [cryptoRow, bankRow] = rows()
  assert.equal(cryptoRow.iban, null)
  assert.equal(bankRow.wallet, null)
})

test('two methods of the same type are both kept, newest first', async () => {
  const first = await create('crypto', crypto)
  const second = await create('crypto', crypto)
  assert.deepEqual(await list(), [second, first])
  assert.deepEqual(await list(otherClientId), [])
})

test('each validation error returns 400 and changes nothing', async () => {
  const savedCrypto = await create('crypto', crypto)
  const savedBank = await create('bank', bank)
  const before = rows()

  const check = async (verb, rest, body, error) => {
    const res = await call(verb, methodsOf(clientId, rest), { body })
    assert.equal(res.status, 400, `${verb} ${JSON.stringify(body)}`)
    assert.deepEqual(res.body, { data: null, error })
  }

  for (const body of [undefined, crypto, { ...crypto, type: 'cash' }, { ...crypto, type: 'toString' }]) {
    await check('POST', '', body, 'Choose Crypto or Bank')
  }

  for (const [type, method, good, overrides, error] of [
    ['crypto', savedCrypto, crypto, { currency: '  ' }, 'Currency is required'],
    ['crypto', savedCrypto, crypto, { wallet: '' }, 'Wallet is required'],
    ['crypto', savedCrypto, crypto, { network: null }, 'Network is required'],
    ['crypto', savedCrypto, crypto, { currency: '', wallet: '', network: '' }, 'Currency is required'],
    ['crypto', savedCrypto, crypto, { currency: '', wallet: 'a b' }, 'Wallet must not contain spaces'],
    ['bank', savedBank, bank, { iban: '' }, 'IBAN is required'],
    ['bank', savedBank, bank, { iban: 'GB83WEST12345698765432' }, 'IBAN is not valid'],
  ]) {
    await check('POST', '', { type, ...good, ...overrides }, error)
    await check('PUT', `/${method.id}`, { ...good, ...overrides }, error)
  }

  assert.deepEqual(rows(), before)
})

test('PUT replaces every field, ignores type and keeps created_at', async () => {
  const method = await create('bank', bank)
  getDb()
    .prepare("UPDATE client_payment_methods SET created_at = '2020-01-01 00:00:00', updated_at = '2020-01-01 00:00:00'")
    .run()

  const res = await call('PUT', methodsOf(clientId, `/${method.id}`), {
    body: { type: 'crypto', iban: bank.iban, company: 'Other Ltd', ...crypto },
  })
  assert.equal(res.status, 200, JSON.stringify(res.body))
  const { updated_at, ...updated } = res.body.data
  assert.notEqual(updated_at, '2020-01-01 00:00:00')
  assert.deepEqual(updated, {
    id: method.id,
    client_id: clientId,
    type: 'bank',
    company: 'Other Ltd',
    iban: bank.iban,
    address: null,
    tax_id: null,
    created_at: '2020-01-01 00:00:00',
  })
  assert.equal(rows()[0].wallet, null)
})

test('an unknown client gives 404 on every route', async () => {
  for (const id of [999999, 'abc']) {
    for (const [verb, rest, body] of [
      ['GET', ''],
      ['POST', '', { type: 'crypto', ...crypto }],
      ['PUT', '/1', crypto],
      ['DELETE', '/1'],
    ]) {
      const res = await call(verb, methodsOf(id, rest), { body })
      assert.equal(res.status, 404, `${verb} ${id}`)
      assert.deepEqual(res.body, { data: null, error: 'Client not found' })
    }
  }
  assert.deepEqual(rows(), [])
})

test('an unknown method, or one of another client, is never shown or changed', async () => {
  const method = await create('crypto', crypto)
  const before = rows()

  assert.deepEqual(await list(otherClientId), [])
  for (const [owner, id] of [[clientId, 999999], [clientId, 'abc'], [otherClientId, method.id]]) {
    for (const [verb, body] of [['PUT', { ...crypto, currency: 'BTC' }], ['DELETE']]) {
      const res = await call(verb, methodsOf(owner, `/${id}`), { body })
      assert.equal(res.status, 404, `${verb} ${owner} ${id}`)
      assert.deepEqual(res.body, { data: null, error: 'Payment method not found' })
    }
  }
  assert.deepEqual(rows(), before)
})

test('deleting a client deletes its methods and no others', async () => {
  await create('crypto', crypto)
  await create('bank', bank)
  const kept = await create('crypto', crypto, otherClientId)

  const res = await call('DELETE', `/${clientId}`)
  assert.equal(res.status, 200, JSON.stringify(res.body))
  assert.deepEqual(rows().map(row => row.id), [kept.id])
})
