import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-payment-details-'))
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
  baseUrl = `http://127.0.0.1:${server.address().port}/api/payment-details`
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
  return { status: res.status, headers: res.headers, body: JSON.parse(text) }
}

const rows = () => getDb().prepare('SELECT * FROM payment_details ORDER BY id').all()

const crypto = { currency: 'USDT', wallet: 'TXyz123AbC', network: 'TRC20' }
const bank = {
  company: 'Example Ltd',
  iban: 'GB82WEST12345698765432',
  address: '1 Example Street\nLondon',
  tax_id: 'GB123456789',
}
const emptyCrypto = { currency: null, wallet: null, network: null }
const emptyBank = { company: null, iban: null, address: null, tax_id: null }

async function details() {
  const res = await call('GET')
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)
  return res.body.data
}

// The first two tests rely on running before anything is saved.
test('every route returns 401 without a cookie and 403 for a manager, writing nothing', async () => {
  for (const [userId, status, error] of [
    [null, 401],
    [managerId, 403, 'Only an admin can do this.'],
  ]) {
    for (const [method, route, body] of [['GET', ''], ['PUT', '/crypto', crypto], ['PUT', '/bank', bank]]) {
      const res = await call(method, route, { body, userId })
      assert.equal(res.status, status, `${method} ${route}`)
      assert.equal(res.body.data, null)
      if (error) assert.equal(res.body.error, error)
    }
  }
  assert.deepEqual(rows(), [])
})

test('before any save GET returns every field as null and is not cached', async () => {
  const res = await call('GET')
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.deepEqual(res.body, { data: { crypto: emptyCrypto, bank: emptyBank }, error: null })
})

test('saving trims the fields, keeps the wallet case and the address line break', async () => {
  const savedCrypto = await call('PUT', '/crypto', {
    body: { currency: '  USDT  ', wallet: '  TXyz123AbC  ', network: '  TRC20  ' },
  })
  assert.equal(savedCrypto.status, 200, JSON.stringify(savedCrypto.body))
  assert.deepEqual(savedCrypto.body, { data: crypto, error: null })

  const savedBank = await call('PUT', '/bank', {
    body: {
      company: '  Example Ltd  ',
      iban: `  ${bank.iban}  `,
      address: `  ${bank.address}  `,
      tax_id: '  GB123456789  ',
    },
  })
  assert.equal(savedBank.status, 200, JSON.stringify(savedBank.body))
  assert.deepEqual(savedBank.body, { data: bank, error: null })

  assert.deepEqual(await details(), { crypto, bank })
})

test('saving one box leaves the other unchanged', async () => {
  await call('PUT', '/crypto', { body: crypto })
  await call('PUT', '/bank', { body: bank })

  const newCrypto = { currency: 'BTC', wallet: 'bc1qExample', network: 'Bitcoin' }
  assert.equal((await call('PUT', '/crypto', { body: newCrypto })).status, 200)
  assert.deepEqual(await details(), { crypto: newCrypto, bank })

  const newBank = { ...bank, company: 'Other Ltd' }
  assert.equal((await call('PUT', '/bank', { body: newBank })).status, 200)
  assert.deepEqual(await details(), { crypto: newCrypto, bank: newBank })
})

test('a field left out or blank is cleared', async () => {
  await call('PUT', '/crypto', { body: crypto })
  await call('PUT', '/bank', { body: bank })

  const savedCrypto = await call('PUT', '/crypto', { body: { currency: 'USDT', network: '   ' } })
  assert.equal(savedCrypto.status, 200)
  assert.deepEqual(savedCrypto.body.data, { ...emptyCrypto, currency: 'USDT' })

  const savedBank = await call('PUT', '/bank', { body: { company: 'Example Ltd', iban: '', address: null } })
  assert.equal(savedBank.status, 200)
  assert.deepEqual(savedBank.body.data, { ...emptyBank, company: 'Example Ltd' })

  assert.deepEqual(await details(), { crypto: savedCrypto.body.data, bank: savedBank.body.data })
})

test('an IBAN is stored without spaces and in capitals', async () => {
  const res = await call('PUT', '/bank', { body: { ...bank, iban: 'gb82 west 1234 5698 7654 32' } })
  assert.equal(res.status, 200)
  assert.equal(res.body.data.iban, 'GB82WEST12345698765432')
  assert.equal(rows()[0].bank_iban, 'GB82WEST12345698765432')
})

test('each validation error returns 400 and changes nothing', async () => {
  await call('PUT', '/crypto', { body: crypto })
  await call('PUT', '/bank', { body: bank })
  const before = rows()

  const long = 'a'.repeat(101)
  const veryLong = 'a'.repeat(256)
  for (const [route, good, overrides, error] of [
    ['/crypto', crypto, { currency: long }, 'Currency must be text of 100 characters or fewer'],
    ['/crypto', crypto, { currency: 5 }, 'Currency must be text of 100 characters or fewer'],
    ['/crypto', crypto, { wallet: veryLong }, 'Wallet must be text of 255 characters or fewer'],
    ['/crypto', crypto, { wallet: 5 }, 'Wallet must be text of 255 characters or fewer'],
    ['/crypto', crypto, { wallet: 'TXyz 123AbC' }, 'Wallet must not contain spaces'],
    ['/crypto', crypto, { network: long }, 'Network must be text of 100 characters or fewer'],
    ['/crypto', crypto, { network: 5 }, 'Network must be text of 100 characters or fewer'],
    ['/bank', bank, { company: long }, 'Company must be text of 100 characters or fewer'],
    ['/bank', bank, { company: 5 }, 'Company must be text of 100 characters or fewer'],
    ['/bank', bank, { iban: long }, 'IBAN is not valid'],
    ['/bank', bank, { iban: 5 }, 'IBAN is not valid'],
    ['/bank', bank, { iban: 'not an iban' }, 'IBAN is not valid'],
    ['/bank', bank, { iban: 'GB83WEST12345698765432' }, 'IBAN is not valid'],
    ['/bank', bank, { address: veryLong }, 'Address must be text of 255 characters or fewer'],
    ['/bank', bank, { address: 5 }, 'Address must be text of 255 characters or fewer'],
    ['/bank', bank, { tax_id: long }, 'TAX ID must be text of 100 characters or fewer'],
    ['/bank', bank, { tax_id: 5 }, 'TAX ID must be text of 100 characters or fewer'],
  ]) {
    const res = await call('PUT', route, { body: { ...good, ...overrides } })
    assert.equal(res.status, 400, JSON.stringify(overrides))
    assert.deepEqual(res.body, { data: null, error })
  }
  assert.deepEqual(rows(), before)
})

test('the table still has exactly one row after several saves', async () => {
  for (let i = 0; i < 2; i++) {
    await call('PUT', '/crypto', { body: crypto })
    await call('PUT', '/bank', { body: bank })
  }
  assert.deepEqual(rows().map(row => row.id), [1])
})
