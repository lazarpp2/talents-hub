import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-deals-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

// The deals table as it was before payment_recipient, with one deal. It has to exist before the
// first getDb() call, so that call runs the migration on it. Foreign keys are off because
// clients and brands do not exist yet.
const oldDb = new Database(process.env.DB_PATH)
oldDb.pragma('foreign_keys = OFF')
oldDb.exec(`
  CREATE TABLE deals (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id         INTEGER NOT NULL REFERENCES clients(id),
    brand_id          INTEGER NOT NULL REFERENCES brands(id),
    cpa               REAL,
    rs_percent        INTEGER,
    fix_fee           REAL,
    streams_committed INTEGER,
    description       TEXT,
    base_url          TEXT,
    api_token         TEXT,
    created_at        TEXT DEFAULT (datetime('now')),
    updated_at        TEXT DEFAULT (datetime('now'))
  )
`)
oldDb.prepare('INSERT INTO deals (client_id, brand_id, cpa) VALUES (?, ?, ?)').run(1, 1, 50)
oldDb.close()

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')
const { createClient, updateClient, validateClient } = await import('../services/clients.service.js')
const { createBrand, updateBrand, validateBrand } = await import('../services/brands.service.js')
const { createPaymentMethod } = await import('../services/clientPaymentMethods.service.js')

const CLIENT = {
  username: 'ninja',
  streamer: 'Tyler',
  channel_url: 'https://twitch.tv/ninja',
  deal_model: 'hybrid',
  type: 'monthly',
  crypto_brands: false,
  payment_type: 'bank',
  main_geo: 'US',
}

const BRAND = {
  brand: 'Acme',
  base_url: 'https://acme.example.com/',
  main_geos: ['US'],
  payment_type: 'bank',
  currency: 'USD',
}

const OPTIONAL = [
  'cpa',
  'rs_percent',
  'fix_fee',
  'streams_committed',
  'description',
  'base_url',
  'api_token',
]

let server
let origin
let cookie
let REQUIRED
let FULL
let METHOD

before(async () => {
  const { lastInsertRowid } = getDb()
    .prepare('INSERT INTO users (email) VALUES (?)')
    .run('admin@example.com')
  const token = jwt.sign({ userId: lastInsertRowid, purpose: 'session' }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
  })
  cookie = `token=${token}`
  REQUIRED = {
    client_id: createClient(validateClient(CLIENT).value).id,
    brand_id: createBrand(validateBrand(BRAND).value).id,
    payment_recipient: 'talents',
    revenue_recipient: 'client',
  }
  METHOD = createPaymentMethod(REQUIRED.client_id, 'crypto', {
    currency: 'USDT',
    wallet: 'TXyz123AbC',
    network: 'TRC20',
  })
  FULL = {
    ...REQUIRED,
    payment_recipient: 'streamer',
    payment_method_id: METHOD.id,
    cpa: 150.25,
    rs_percent: 40,
    fix_fee: 1000,
    streams_committed: 12,
    description: 'Two streams a week',
    base_url: 'https://deal.example.com/',
    api_token: 'test-token',
  }
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

async function call(method, { body, auth = true, id, resource = 'deals' } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (auth) headers.cookie = cookie
  const base = `${origin}/api/${resource}`
  const url = id === undefined ? base : `${base}/${id}`
  const res = await fetch(url, { method, headers, body: body && JSON.stringify(body) })
  return { status: res.status, headers: res.headers, body: await res.json() }
}

const create = overrides => call('POST', { body: { ...REQUIRED, ...overrides } })

async function assertRejected(overrides, error) {
  const before = allRows()
  const res = await create(overrides)
  assert.equal(res.status, 400, JSON.stringify(overrides))
  assert.deepEqual(res.body, { data: null, error })
  assert.deepEqual(allRows(), before)
}

const allRows = () => getDb().prepare('SELECT * FROM deals ORDER BY id').all()

const NOT_FOUND = { data: null, error: 'Deal not found' }

test('the migration keeps the existing deal and adds the payment and revenue columns', () => {
  const columns = getDb().pragma('table_info(deals)').map(column => column.name)
  assert.ok(columns.includes('payment_recipient'))
  assert.ok(columns.includes('payment_method_id'))
  assert.ok(columns.includes('revenue_recipient'))
  const [row, ...rest] = allRows()
  assert.equal(rest.length, 0)
  assert.equal(row.cpa, 50)
  assert.equal(row.payment_recipient, null)
  assert.equal(row.payment_method_id, null)
  assert.equal(row.revenue_recipient, 'client')
  getDb().prepare('DELETE FROM deals').run()
})

test('every route without a cookie returns 401 and changes nothing', async () => {
  const { data } = (await create({ api_token: 'test-token' })).body
  const before = allRows()
  for (const res of [
    await call('GET', { auth: false }),
    await call('GET', { id: data.id, auth: false }),
    await call('POST', { body: REQUIRED, auth: false }),
    await call('PUT', { id: data.id, body: REQUIRED, auth: false }),
    await call('DELETE', { id: data.id, auth: false }),
  ]) {
    assert.equal(res.status, 401)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual(allRows(), before)
  getDb().prepare('DELETE FROM deals').run()
})

test('GET with no deals returns an empty list', async () => {
  const res = await call('GET')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: [], error: null })
})

test('a full POST returns every field except api_token, which GET /:id adds with payment_method', async () => {
  const res = await call('POST', { body: FULL })
  assert.equal(res.status, 201)
  assert.equal(res.body.error, null)

  const { id, created_at, updated_at, ...fields } = res.body.data
  const { api_token, ...expected } = FULL
  assert.deepEqual(fields, {
    ...expected,
    username: CLIENT.username,
    streamer: CLIENT.streamer,
    main_geo: CLIENT.main_geo,
    brand: BRAND.brand,
  })
  assert.ok(id && created_at && updated_at)

  const list = await call('GET')
  assert.deepEqual(list.body.data, [res.body.data])
  assert.ok(!('api_token' in list.body.data[0]))
  assert.ok(!('payment_method' in res.body.data))
  assert.ok(!('payment_method' in list.body.data[0]))

  const one = await call('GET', { id })
  assert.equal(one.status, 200)
  assert.equal(one.headers.get('cache-control'), 'no-store')
  assert.deepEqual(one.body, {
    data: { ...res.body.data, api_token, payment_method: METHOD },
    error: null,
  })
})

test('only the required fields gives null optionals', async () => {
  const { status, body } = await create()
  assert.equal(status, 201)
  const { data } = (await call('GET', { id: body.data.id })).body
  for (const key of OPTIONAL) assert.equal(data[key], null, key)
})

test('each payment recipient is accepted and returned', async () => {
  for (const payment_recipient of ['talents', 'streamer']) {
    const res = await create({ payment_recipient, payment_method_id: METHOD.id })
    const methodId = payment_recipient === 'streamer' ? METHOD.id : null
    assert.equal(res.status, 201)
    assert.equal(res.body.data.payment_recipient, payment_recipient)
    assert.equal(res.body.data.payment_method_id, methodId)
    const { id } = res.body.data
    const listed = (await call('GET')).body.data.find(deal => deal.id === id)
    assert.equal(listed.payment_recipient, payment_recipient)
    assert.equal(listed.payment_method_id, methodId)
    const one = (await call('GET', { id })).body.data
    assert.equal(one.payment_recipient, payment_recipient)
    assert.equal(one.payment_method_id, methodId)
    assert.deepEqual(one.payment_method, methodId === null ? null : METHOD)
  }
})

test('a missing or unknown payment recipient is rejected', async () => {
  for (const payment_recipient of [undefined, null, '', 'brand', 'Talents', 1, ['talents']]) {
    await assertRejected({ payment_recipient }, 'Choose who receives the payment')
  }
})

test('each revenue recipient is accepted and returned', async () => {
  for (const revenue_recipient of ['talents', 'client']) {
    const res = await create({ revenue_recipient })
    assert.equal(res.status, 201)
    assert.equal(res.body.data.revenue_recipient, revenue_recipient)
    const { id } = res.body.data
    const listed = (await call('GET')).body.data.find(deal => deal.id === id)
    assert.equal(listed.revenue_recipient, revenue_recipient)
    assert.equal((await call('GET', { id })).body.data.revenue_recipient, revenue_recipient)
  }
})

test('a missing or unknown revenue recipient is rejected', async () => {
  for (const revenue_recipient of [undefined, null, '', 'streamer', 'Talents', 1, ['talents']]) {
    await assertRejected({ revenue_recipient }, 'Choose who takes the revenue')
  }
})

test('a PUT can change the revenue recipient', async () => {
  const { data: created } = (await create()).body
  assert.equal(created.revenue_recipient, 'client')

  const res = await put(created.id, { ...REQUIRED, revenue_recipient: 'talents' })
  assert.equal(res.status, 200)
  assert.equal(res.body.data.revenue_recipient, 'talents')
  assert.equal(dealRow(created.id).revenue_recipient, 'talents')
})

test('a streamer deal needs a payment method of its client', async () => {
  const payment_recipient = 'streamer'
  for (const payment_method_id of [undefined, null, 1.5, String(METHOD.id)]) {
    await assertRejected({ payment_recipient, payment_method_id }, 'Choose how the streamer is paid')
  }

  const other = createClient(validateClient(CLIENT).value)
  const othersMethod = createPaymentMethod(other.id, 'bank', { iban: 'GB82WEST12345698765432' })
  for (const payment_method_id of [999999, othersMethod.id]) {
    await assertRejected({ payment_recipient, payment_method_id }, 'Payment method not found')
  }
  assert.equal((await call('DELETE', { resource: 'clients', id: other.id })).status, 200)
})

test('a payment method with a deal cannot be deleted until the deal is', async () => {
  const method = createPaymentMethod(REQUIRED.client_id, 'crypto', {
    currency: 'BTC',
    wallet: 'bc1qExample',
    network: 'Bitcoin',
  })
  const other = createClient(validateClient(CLIENT).value)
  const { data } = (
    await create({ payment_recipient: 'streamer', payment_method_id: method.id })
  ).body
  const resource = `clients/${REQUIRED.client_id}/payment-methods`
  const methodRow = () =>
    getDb().prepare('SELECT * FROM client_payment_methods WHERE id = ?').get(method.id)

  const refused = await call('DELETE', { resource, id: method.id })
  assert.equal(refused.status, 409)
  assert.deepEqual(refused.body, {
    data: null,
    error: 'A deal uses this payment method. Delete the deal first.',
  })
  assert.ok(methodRow())

  const elsewhere = await call('DELETE', {
    resource: `clients/${other.id}/payment-methods`,
    id: method.id,
  })
  assert.equal(elsewhere.status, 404)
  assert.deepEqual(elsewhere.body, { data: null, error: 'Payment method not found' })

  assert.equal((await call('DELETE', { id: data.id })).status, 200)
  const res = await call('DELETE', { resource, id: method.id })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: { id: method.id }, error: null })
  assert.equal(methodRow(), undefined)
  assert.equal((await call('DELETE', { resource: 'clients', id: other.id })).status, 200)
})

test('0 is stored as 0, not null', async () => {
  const zeros = { cpa: 0, rs_percent: 0, fix_fee: 0, streams_committed: 0 }
  const { status, body } = await create(zeros)
  assert.equal(status, 201)
  const { data } = (await call('GET', { id: body.data.id })).body
  for (const key of Object.keys(zeros)) assert.equal(data[key], 0, key)
})

test('a newer deal is listed first', async () => {
  const res = await create({ description: 'newest' })
  const list = await call('GET')
  assert.deepEqual(list.body.data[0], res.body.data)
  const ids = list.body.data.map(deal => deal.id)
  assert.deepEqual(ids, [...ids].sort((a, b) => b - a))
})

test('a missing, non-integer or unknown client_id or brand_id is rejected', async () => {
  for (const [key, missing, unknown] of [
    ['client_id', 'Choose a client', 'Client not found'],
    ['brand_id', 'Choose a brand', 'Brand not found'],
  ]) {
    for (const value of [undefined, null, 1.5, String(REQUIRED[key])]) {
      await assertRejected({ [key]: value }, missing)
    }
    await assertRejected({ [key]: 999999 }, unknown)
  }
})

test('invalid values are rejected', async () => {
  for (const rs_percent of [1.5, 101, -1, '5']) {
    await assertRejected({ rs_percent }, 'RS% must be a whole number from 0 to 100')
  }
  for (const cpa of [1.005, -1]) {
    await assertRejected({ cpa }, 'CPA must be a number of 0 or more, with up to 2 decimals')
  }
  await assertRejected({ fix_fee: -1 }, 'Fix Fee must be a number of 0 or more, with up to 2 decimals')
  await assertRejected({ streams_committed: 1.5 }, 'Streams Committed must be a whole number of 0 or more')
  await assertRejected({ description: 'a'.repeat(256) }, 'KPI / Description must be 255 characters or fewer')
  await assertRejected({ base_url: 'javascript:alert(1)' }, 'Base URL is not a valid link')
  await assertRejected({ api_token: 'a'.repeat(2001) }, 'API Token is not valid')
})

test('a 255-character description is accepted', async () => {
  const description = 'a'.repeat(255)
  const res = await create({ description })
  assert.equal(res.status, 201)
  assert.equal(res.body.data.description, description)
})

test('renaming the client and the brand changes the listed deal', async () => {
  const { data } = (await create()).body
  updateClient(REQUIRED.client_id, validateClient({ ...CLIENT, username: 'shroud' }).value)
  updateBrand(REQUIRED.brand_id, validateBrand({ ...BRAND, brand: 'Globex' }).value)
  const listed = (await call('GET')).body.data.find(deal => deal.id === data.id)
  assert.equal(listed.username, 'shroud')
  assert.equal(listed.brand, 'Globex')
})

test('DELETE removes only that deal, and a second DELETE returns 404', async () => {
  const { data } = (await create()).body
  const before = (await call('GET')).body.data

  const res = await call('DELETE', { id: data.id })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: { id: data.id }, error: null })
  assert.deepEqual((await call('GET')).body.data, before.filter(deal => deal.id !== data.id))

  const again = await call('DELETE', { id: data.id })
  assert.equal(again.status, 404)
  assert.deepEqual(again.body, NOT_FOUND)
})

test('GET, PUT and DELETE on an unknown or non-numeric id return 404', async () => {
  const before = allRows()
  for (const id of [999999, 'abc']) {
    for (const res of [
      await call('GET', { id }),
      await call('PUT', { id, body: REQUIRED }),
      await call('DELETE', { id }),
    ]) {
      assert.equal(res.status, 404, String(id))
      assert.deepEqual(res.body, NOT_FOUND)
    }
  }
  assert.deepEqual(allRows(), before)
})

test('a client with a deal cannot be deleted until the deal is', async () => {
  const client = createClient(validateClient(CLIENT).value)
  const { data } = (await create({ client_id: client.id })).body
  const clientRow = () => getDb().prepare('SELECT * FROM clients WHERE id = ?').get(client.id)
  const dealRow = () => getDb().prepare('SELECT * FROM deals WHERE id = ?').get(data.id)

  const refused = await call('DELETE', { resource: 'clients', id: client.id })
  assert.equal(refused.status, 409)
  assert.deepEqual(refused.body, { data: null, error: 'This client has deals. Delete them first.' })
  assert.ok(clientRow())
  assert.ok(dealRow())

  assert.equal((await call('DELETE', { id: data.id })).status, 200)
  const res = await call('DELETE', { resource: 'clients', id: client.id })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: { id: client.id }, error: null })
  assert.equal(clientRow(), undefined)
})

const dealRow = id => getDb().prepare('SELECT * FROM deals WHERE id = ?').get(id)

const put = (id, body) => call('PUT', { id, body })

test('a full PUT replaces every field', async () => {
  const { data: created } = (await create()).body
  const others = () => allRows().filter(row => row.id !== created.id)
  const before = others()

  const res = await put(created.id, FULL)
  assert.equal(res.status, 200)
  const { api_token, ...expected } = FULL
  assert.deepEqual(res.body, {
    data: { ...created, ...expected, updated_at: res.body.data.updated_at },
    error: null,
  })
  assert.ok(!('api_token' in res.body.data))
  assert.ok(!('payment_method' in res.body.data))

  const listed = (await call('GET')).body.data.find(deal => deal.id === created.id)
  assert.deepEqual(listed, res.body.data)
  assert.deepEqual((await call('GET', { id: created.id })).body.data, {
    ...res.body.data,
    api_token,
    payment_method: METHOD,
  })
  assert.deepEqual(others(), before)
})

test('a PUT with only the required fields clears the optional ones', async () => {
  const { data: created } = (await create(FULL)).body

  const res = await put(created.id, REQUIRED)
  assert.equal(res.status, 200)
  assert.equal(res.body.data.payment_recipient, 'talents')
  assert.equal(res.body.data.payment_method_id, null)
  const { data } = (await call('GET', { id: created.id })).body
  for (const key of OPTIONAL) assert.equal(data[key], null, key)
  assert.equal(data.payment_method, null)
})

test('a PUT can move a deal to another client and brand', async () => {
  const client = createClient(
    validateClient({ ...CLIENT, username: 'pokimane', streamer: 'Imane', main_geo: 'CA' }).value,
  )
  const brand = createBrand(validateBrand({ ...BRAND, brand: 'Initech' }).value)
  const { data: created } = (await create()).body

  const res = await put(created.id, { ...REQUIRED, client_id: client.id, brand_id: brand.id })
  assert.equal(res.status, 200)
  const { client_id, brand_id, username, streamer, main_geo, brand: name } = res.body.data
  assert.deepEqual(
    { client_id, brand_id, username, streamer, main_geo, brand: name },
    {
      client_id: client.id,
      brand_id: brand.id,
      username: 'pokimane',
      streamer: 'Imane',
      main_geo: 'CA',
      brand: 'Initech',
    },
  )

  assert.equal((await call('DELETE', { id: created.id })).status, 200)
  assert.equal((await call('DELETE', { resource: 'clients', id: client.id })).status, 200)
  getDb().prepare('DELETE FROM brands WHERE id = ?').run(brand.id)
})

test("a PUT cannot keep the old client's payment method on a new client", async () => {
  const client = createClient(validateClient(CLIENT).value)
  const { data: created } = (await create(FULL)).body
  const before = allRows()

  const res = await put(created.id, { ...FULL, client_id: client.id })
  assert.equal(res.status, 400)
  assert.deepEqual(res.body, { data: null, error: 'Payment method not found' })
  assert.deepEqual(allRows(), before)
  assert.equal((await call('DELETE', { resource: 'clients', id: client.id })).status, 200)
})

test('an invalid PUT changes nothing', async () => {
  const { data: created } = (await create(FULL)).body
  const before = allRows()

  const res = await put(created.id, { ...FULL, rs_percent: 101 })
  assert.equal(res.status, 400)
  assert.deepEqual(res.body, { data: null, error: 'RS% must be a whole number from 0 to 100' })
  assert.deepEqual(allRows(), before)
})

test('a PUT refreshes updated_at', async () => {
  const { data: created } = (await create()).body
  const old = '2020-01-01 00:00:00'
  getDb().prepare('UPDATE deals SET updated_at = ? WHERE id = ?').run(old, created.id)

  const res = await put(created.id, REQUIRED)
  assert.equal(res.status, 200)
  assert.notEqual(res.body.data.updated_at, old)
  assert.equal(dealRow(created.id).updated_at, res.body.data.updated_at)
})

// Runs check on a new deal that has one fix_fee invoice per amount, then removes those invoices.
async function withInvoicedDeal(amounts, check) {
  const { data } = (await create(FULL)).body
  const insert = getDb().prepare(
    `INSERT INTO invoices (source, deal_id, streamer, receiver, payment_type, payment_details, amount, currency)
     VALUES ('fix_fee', ?, 'Tyler', 'talents', 'bank', '{}', ?, 'USD')`,
  )
  for (const amount of amounts) insert.run(data.id, amount)
  try {
    await check(data.id)
  } finally {
    getDb().prepare('DELETE FROM invoices WHERE deal_id = ?').run(data.id)
  }
}

async function assertConflict(id, request, error) {
  const before = dealRow(id)
  const res = await request()
  assert.equal(res.status, 409)
  assert.deepEqual(res.body, { data: null, error })
  assert.deepEqual(dealRow(id), before)
}

test('an invoiced deal cannot be deleted', async () => {
  await withInvoicedDeal([100], async id => {
    await assertConflict(
      id,
      () => call('DELETE', { id }),
      'This deal has invoices and cannot be deleted.',
    )
  })
})

test('a deal without invoices can be deleted', async () => {
  const { data } = (await create(FULL)).body
  assert.equal((await call('DELETE', { id: data.id })).status, 200)
  assert.equal(dealRow(data.id), undefined)
})

test('an invoiced deal keeps its client and brand', async () => {
  const client = createClient(validateClient({ ...CLIENT, username: 'valkyrae' }).value)
  const brand = createBrand(validateBrand({ ...BRAND, brand: 'Hooli' }).value)
  const error = 'This deal has invoices, so its client and brand cannot be changed.'
  await withInvoicedDeal([100], async id => {
    for (const change of [{ client_id: client.id }, { brand_id: brand.id }]) {
      const body = { ...REQUIRED, fix_fee: FULL.fix_fee, ...change }
      await assertConflict(id, () => put(id, body), error)
    }
  })
})

test('the fix fee of an invoiced deal cannot go below the invoiced total', async () => {
  const error = 'Fix Fee cannot be lower than the amount already invoiced (1,000.5).'
  await withInvoicedDeal([600.25, 400.25], async id => {
    for (const fix_fee of [1000.49, 0, null]) {
      await assertConflict(id, () => put(id, { ...FULL, fix_fee }), error)
    }
  })
})

test('the fix fee of an invoiced deal can be lowered to the invoiced total or raised', async () => {
  await withInvoicedDeal([0.1, 0.2], async id => {
    for (const fix_fee of [0.3, 5000]) {
      const res = await put(id, { ...FULL, fix_fee })
      assert.equal(res.status, 200, String(fix_fee))
      assert.ok(!('api_token' in res.body.data))
      assert.equal(dealRow(id).fix_fee, fix_fee)
    }
  })
})

test('the other fields of an invoiced deal can be edited', async () => {
  await withInvoicedDeal([100], async id => {
    const changes = { cpa: 1, rs_percent: 2, description: 'edited', payment_recipient: 'talents' }
    const res = await put(id, { ...FULL, ...changes })
    assert.equal(res.status, 200)
    for (const [key, value] of Object.entries(changes)) assert.equal(res.body.data[key], value, key)
    assert.equal(res.body.data.payment_method_id, null)
  })
})
