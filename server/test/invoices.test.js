import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-invoices-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

// The invoices table as it was before month_closure_id and month, with one invoice. It has to exist
// before the first getDb() call, so that call runs the migration on it. Foreign keys are off because
// deals do not exist yet.
const oldDb = new Database(process.env.DB_PATH)
oldDb.pragma('foreign_keys = OFF')
oldDb.exec(`
  CREATE TABLE invoices (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    source          TEXT NOT NULL,
    deal_id         INTEGER REFERENCES deals(id),
    streamer        TEXT NOT NULL,
    brand           TEXT,
    company_name    TEXT,
    company_address TEXT,
    tax_id          TEXT,
    receiver        TEXT NOT NULL,
    payment_type    TEXT NOT NULL,
    payment_details TEXT NOT NULL,
    amount          REAL NOT NULL,
    currency        TEXT NOT NULL,
    created_at      TEXT DEFAULT (datetime('now'))
  )
`)
oldDb
  .prepare(
    `INSERT INTO invoices (source, streamer, receiver, payment_type, payment_details, amount, currency)
     VALUES ('fix_fee', 'Old', 'talents', 'bank', '{}', 12.5, 'EUR')`,
  )
  .run()
const oldRow = oldDb.prepare('SELECT * FROM invoices').get()
oldDb.close()

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')
const { createClient, updateClient, validateClient } = await import('../services/clients.service.js')
const { createBrand, updateBrand, validateBrand } = await import('../services/brands.service.js')
const { createDeal, updateDeal, validateDeal } = await import('../services/deals.service.js')
const { createPaymentMethod, deletePaymentMethod } = await import(
  '../services/clientPaymentMethods.service.js'
)
const { saveBank, saveCrypto } = await import('../services/paymentDetails.service.js')
const { dealHasInvoices, fixFeeInvoiced } = await import('../services/invoices.service.js')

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
  currency: 'EUR',
  company_name: 'Acme Ltd',
  company_address: '1 Main Street, Valletta',
  tax_id: 'MT12345678',
}

const CRYPTO = { currency: 'USDT', wallet: 'TXyz123AbC', network: 'TRC20' }
const BANK = {
  company: 'Tyler Ltd',
  iban: 'GB82WEST12345698765432',
  address: '3 High Street, London',
  tax_id: 'GB999',
}
const TALENTS_CRYPTO = { currency: 'BTC', wallet: 'bc1qTalents', network: 'Bitcoin' }
const TALENTS_BANK = {
  company: 'Talents Ltd',
  iban: 'DE89370400440532013000',
  address: '4 Low Street, Berlin',
  tax_id: null,
}

let server
let origin
let adminCookie
let managerCookie
let client
let brand
let cryptoMethod
let bankMethod
// Read before beforeEach empties the table.
let migratedRows

const sessionFor = (email, role) => {
  const { lastInsertRowid } = getDb()
    .prepare('INSERT INTO users (email, role) VALUES (?, ?)')
    .run(email, role)
  const token = jwt.sign({ userId: lastInsertRowid, purpose: 'session' }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
  })
  return `token=${token}`
}

before(async () => {
  migratedRows = getDb().prepare('SELECT * FROM invoices').all()
  adminCookie = sessionFor('admin@example.com', 'admin')
  managerCookie = sessionFor('manager@example.com', 'manager')
  client = createClient(validateClient(CLIENT).value)
  brand = createBrand(validateBrand(BRAND).value)
  cryptoMethod = createPaymentMethod(client.id, 'crypto', CRYPTO)
  bankMethod = createPaymentMethod(client.id, 'bank', BANK)
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
})

beforeEach(() => {
  getDb().prepare('DELETE FROM invoices').run()
  getDb().prepare('DELETE FROM month_closures').run()
  getDb().prepare('DELETE FROM deals').run()
  saveCrypto(TALENTS_CRYPTO)
  saveBank(TALENTS_BANK)
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

async function call(method, url = '', { body, cookie = adminCookie } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (cookie) headers.cookie = cookie
  const res = await fetch(`${origin}/api/invoices${url}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
  })
  return { status: res.status, headers: res.headers, body: await res.json() }
}

const newDeal = (overrides = {}) =>
  createDeal(
    validateDeal({
      client_id: client.id,
      brand_id: brand.id,
      payment_recipient: 'talents',
      revenue_recipient: 'client',
      fix_fee: 1000,
      ...overrides,
    }).value,
  )

const talentsBody = (deal, overrides) => ({
  deal_id: deal.id,
  receiver: 'talents',
  payment_type: 'bank',
  amount: 100,
  ...overrides,
})

const post = (body, options) => call('POST', '/fix-fees', { body, ...options })

const allRows = () => getDb().prepare('SELECT * FROM invoices ORDER BY id').all()

const listedDeal = async deal =>
  (await call('GET', '/fix-fees')).body.data.find(row => row.deal_id === deal.id)

async function assertRejected(body, error) {
  const before = allRows()
  const res = await post(body)
  assert.equal(res.status, 400, JSON.stringify(body))
  assert.deepEqual(res.body, { data: null, error })
  assert.deepEqual(allRows(), before)
}

test('every route without a cookie returns 401 and stores nothing', async () => {
  const deal = newDeal()
  for (const res of [
    await call('GET', '/fix-fees', { cookie: null }),
    await call('GET', '/talents-payment-methods', { cookie: null }),
    await post(talentsBody(deal), { cookie: null }),
    await call('GET', '', { cookie: null }),
    await call('GET', '/1', { cookie: null }),
    await call('DELETE', '/1', { cookie: null }),
  ]) {
    assert.equal(res.status, 401)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual(allRows(), [])
})

test('a manager can read the Talents payment methods and generate an invoice', async () => {
  const methods = await call('GET', '/talents-payment-methods', { cookie: managerCookie })
  assert.equal(methods.status, 200)
  assert.equal(methods.headers.get('cache-control'), 'no-store')
  assert.deepEqual(methods.body.data, [
    { type: 'bank', complete: true, ...TALENTS_BANK },
    { type: 'crypto', complete: true, ...TALENTS_CRYPTO },
  ])
  const res = await post(talentsBody(newDeal()), { cookie: managerCookie })
  assert.equal(res.status, 201)
})

test('a Talents method with a required field missing is not complete and cannot be used', async () => {
  saveCrypto({ ...TALENTS_CRYPTO, network: null })
  saveBank({ ...TALENTS_BANK, iban: null })
  const { data } = (await call('GET', '/talents-payment-methods')).body
  assert.deepEqual(
    data.map(method => [method.type, method.complete]),
    [['bank', false], ['crypto', false]],
  )
  const deal = newDeal()
  for (const payment_type of ['bank', 'crypto']) {
    await assertRejected(
      talentsBody(deal, { payment_type }),
      'The Talents payment details are not filled in',
    )
  }
})

test('the fix fee list holds only deals with a fix fee, newest first', async () => {
  const first = newDeal()
  newDeal({ fix_fee: null })
  newDeal({ fix_fee: 0 })
  const second = newDeal({ fix_fee: 0.5, payment_recipient: 'streamer', payment_method_id: bankMethod.id })

  const { status, body } = await call('GET', '/fix-fees')
  assert.equal(status, 200)
  assert.deepEqual(body.data.map(row => row.deal_id), [second.id, first.id])
  assert.deepEqual(body.data[0], {
    deal_id: second.id,
    client_id: client.id,
    username: CLIENT.username,
    streamer: CLIENT.streamer,
    brand_id: brand.id,
    brand: BRAND.brand,
    currency: 'EUR',
    fix_fee: 0.5,
    talents_share: 0.05,
    invoiced: 0,
    balance: 0.5,
    payment_recipient: 'streamer',
    payment_method_id: bankMethod.id,
    missing_brand_fields: [],
    created_at: second.created_at,
  })
})

test("talents_share is 10% of the fix fee, rounded to the cent", async () => {
  const deal = newDeal({ fix_fee: 1234.56 })
  assert.equal((await listedDeal(deal)).talents_share, 123.46)
})

test("section is 'our' only for a talents deal with a talents receiver", async () => {
  const own = newDeal()
  const streamers = newDeal({ payment_recipient: 'streamer', payment_method_id: bankMethod.id })
  const toStreamer = { receiver: 'streamer', payment_method_id: bankMethod.id }
  for (const [body, section] of [
    [talentsBody(own), 'our'],
    [talentsBody(own, { section: null }), 'our'],
    [talentsBody(own, toStreamer), null],
    [talentsBody(own, { ...toStreamer, section: 'our' }), null],
    [talentsBody(streamers), null],
    [talentsBody(streamers, { section: 'our' }), null],
  ]) {
    const res = await post(body)
    assert.equal(res.status, 201, res.body.error)
    assert.equal(res.body.data.section, section, JSON.stringify(body))
  }

  const closed = await postClosure(closureBody(addClosure(own), { section: 'our' }))
  assert.equal(closed.status, 201, closed.body.error)
  assert.equal(closed.body.data.section, null)
})

test("editing the deal's payment recipient leaves an issued invoice's section", async () => {
  const deal = newDeal()
  const { data } = (await post(talentsBody(deal))).body
  updateDeal(
    deal.id,
    validateDeal({
      client_id: client.id,
      brand_id: brand.id,
      payment_recipient: 'streamer',
      revenue_recipient: 'client',
      payment_method_id: bankMethod.id,
      fix_fee: 1000,
    }).value,
  )
  assert.equal((await listedDeal(deal)).payment_recipient, 'streamer')
  assert.equal((await call('GET', `/${data.id}`)).body.data.section, 'our')
})

test('partial invoices reduce the balance to exactly 0', async () => {
  const deal = newDeal({ fix_fee: 0.3 })
  assert.equal(dealHasInvoices(deal.id), false)
  assert.equal(fixFeeInvoiced(deal.id), 0)

  assert.equal((await post(talentsBody(deal, { amount: 0.1 }))).status, 201)
  assert.equal((await listedDeal(deal)).balance, 0.2)
  assert.equal(dealHasInvoices(deal.id), true)

  assert.equal((await post(talentsBody(deal, { amount: 0.2 }))).status, 201)
  const row = await listedDeal(deal)
  assert.equal(row.invoiced, 0.3)
  assert.equal(row.balance, 0)
})

test('an amount over the balance is rejected and nothing is stored', async () => {
  const error = 'Invoice Amount cannot be more than the available amount'
  const deal = newDeal({ fix_fee: 100 })
  await assertRejected(talentsBody(deal, { amount: 100.01 }), error)
  assert.equal((await post(talentsBody(deal, { amount: 100 }))).status, 201)
  await assertRejected(talentsBody(deal, { amount: 0.01 }), error)
})

test('each validation error is reported', async () => {
  const deal = newDeal()
  for (const deal_id of [undefined, null, 1.5, String(deal.id)]) {
    await assertRejected(talentsBody(deal, { deal_id }), 'Choose a deal')
  }
  await assertRejected(talentsBody(deal, { deal_id: 999999 }), 'Deal not found')
  for (const fix_fee of [null, 0]) {
    await assertRejected(talentsBody(newDeal({ fix_fee })), 'This deal has no Fix Fee')
  }
  for (const receiver of [undefined, 'brand', 'Talents']) {
    await assertRejected(talentsBody(deal, { receiver }), 'Choose who receives the payment')
  }
  for (const payment_method_id of [undefined, 1.5, String(bankMethod.id)]) {
    await assertRejected(
      talentsBody(deal, { receiver: 'streamer', payment_method_id }),
      'Choose a payment method',
    )
  }
  const other = createClient(validateClient({ ...CLIENT, username: 'other', streamer: 'Other' }).value)
  const othersMethod = createPaymentMethod(other.id, 'bank', BANK)
  for (const payment_method_id of [999999, othersMethod.id]) {
    await assertRejected(
      talentsBody(deal, { receiver: 'streamer', payment_method_id }),
      'Payment method not found',
    )
  }
  for (const payment_type of [undefined, 'cash', 'toString']) {
    await assertRejected(talentsBody(deal, { payment_type }), 'Choose Crypto or Bank')
  }
  for (const amount of [undefined, null, '100', 0, -1, 1.005]) {
    await assertRejected(
      talentsBody(deal, { amount }),
      'Invoice Amount must be more than 0, with up to 2 decimals',
    )
  }
})

test('missing brand fields are listed and block the invoice', async () => {
  const incomplete = createBrand(validateBrand(BRAND).value)
  getDb()
    .prepare('UPDATE brands SET company_name = NULL, tax_id = NULL, currency = NULL WHERE id = ?')
    .run(incomplete.id)
  const deal = newDeal({ brand_id: incomplete.id })
  const labels = ['Company Name', 'Tax ID', 'Currency']
  assert.deepEqual((await listedDeal(deal)).missing_brand_fields, labels)
  await assertRejected(talentsBody(deal), `Add these to the brand first: ${labels.join(', ')}`)
})

test('each receiver and payment type stores its own fields', async () => {
  const deal = newDeal()
  for (const [body, receiver, payment_type, details] of [
    [{ receiver: 'streamer', payment_method_id: cryptoMethod.id }, 'streamer', 'crypto', CRYPTO],
    [{ receiver: 'streamer', payment_method_id: bankMethod.id }, 'streamer', 'bank', BANK],
    [{ receiver: 'talents', payment_type: 'crypto' }, 'talents', 'crypto', TALENTS_CRYPTO],
    [{ receiver: 'talents', payment_type: 'bank' }, 'talents', 'bank', TALENTS_BANK],
  ]) {
    // streamer, brand and currency in the body are ignored.
    const res = await post({
      deal_id: deal.id,
      amount: 10.5,
      streamer: 'x',
      brand: 'x',
      currency: 'USD',
      ...body,
    })
    assert.equal(res.status, 201)
    const { id, created_at, ...fields } = res.body.data
    assert.ok(created_at)
    assert.deepEqual(fields, {
      number: `PF-${String(id).padStart(5, '0')}`,
      source: 'fix_fee',
      section: receiver === 'talents' ? 'our' : null,
      status: 'generated',
      deal_id: deal.id,
      month_closure_id: null,
      month: null,
      streamer: CLIENT.streamer,
      brand: BRAND.brand,
      receiver,
      payment_type,
      amount: 10.5,
      currency: 'EUR',
    })

    const one = await call('GET', `/${id}`)
    assert.equal(one.status, 200)
    assert.equal(one.headers.get('cache-control'), 'no-store')
    assert.deepEqual(one.body.data, {
      ...res.body.data,
      company_name: BRAND.company_name,
      company_address: BRAND.company_address,
      tax_id: BRAND.tax_id,
      payment_details: details,
    })
  }

  const list = await call('GET')
  assert.equal(list.status, 200)
  assert.equal(list.body.data.length, 4)
  const ids = list.body.data.map(invoice => invoice.id)
  assert.deepEqual(ids, [...ids].sort((a, b) => b - a))
  for (const invoice of list.body.data) assert.ok(!('payment_details' in invoice))
})

test('a new invoice has status generated in the response, the list and GET /:id', async () => {
  const res = await post(talentsBody(newDeal()))
  assert.equal(res.status, 201, res.body.error)
  assert.equal(res.body.data.status, 'generated')
  assert.equal((await call('GET')).body.data[0].status, 'generated')
  assert.equal((await call('GET', `/${res.body.data.id}`)).body.data.status, 'generated')
})

test('later edits do not change an issued invoice', async () => {
  const method = createPaymentMethod(client.id, 'crypto', CRYPTO)
  const deal = newDeal()
  const { data } = (
    await post({ deal_id: deal.id, receiver: 'streamer', payment_method_id: method.id, amount: 5 })
  ).body
  const before = (await call('GET', `/${data.id}`)).body

  updateBrand(
    brand.id,
    validateBrand({ ...BRAND, brand: 'Globex', company_name: 'Globex', currency: 'USD' }).value,
  )
  updateClient(client.id, validateClient({ ...CLIENT, streamer: 'Renamed' }).value)
  assert.equal(deletePaymentMethod(client.id, method.id), true)

  assert.deepEqual((await call('GET', `/${data.id}`)).body, before)
})

test('GET on an unknown or non-numeric id returns 404', async () => {
  for (const id of [999999, 'abc']) {
    const res = await call('GET', `/${id}`)
    assert.equal(res.status, 404)
    assert.deepEqual(res.body, { data: null, error: 'Invoice not found' })
  }
})

test('deleting a fix fee invoice returns its amount to the deal', async () => {
  const deal = newDeal({ fix_fee: 0.3 })
  const first = (await post(talentsBody(deal, { amount: 0.1 }))).body.data
  const second = (await post(talentsBody(deal, { amount: 0.2 }))).body.data
  assert.equal((await listedDeal(deal)).balance, 0)

  const res = await call('DELETE', `/${second.id}`)
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: { id: second.id }, error: null })
  const row = await listedDeal(deal)
  assert.equal(row.invoiced, 0.1)
  assert.equal(row.balance, 0.2)
  assert.equal((await call('GET', `/${second.id}`)).status, 404)
  assert.deepEqual(allRows().map(invoice => invoice.id), [first.id])

  const again = await post(talentsBody(deal, { amount: 0.2 }))
  assert.equal(again.status, 201)
  assert.ok(again.body.data.id > second.id)
  assert.equal((await listedDeal(deal)).balance, 0)
})

test("deleting one deal's invoice leaves another deal's balance unchanged", async () => {
  const deal = newDeal()
  const other = newDeal()
  const { data } = (await post(talentsBody(deal))).body
  assert.equal((await post(talentsBody(other))).status, 201)

  assert.equal((await call('DELETE', `/${data.id}`)).status, 200)
  assert.equal((await listedDeal(deal)).balance, 1000)
  assert.equal((await listedDeal(other)).balance, 900)
})

test('a manager can delete an invoice', async () => {
  const { data } = (await post(talentsBody(newDeal()))).body
  assert.equal((await call('DELETE', `/${data.id}`, { cookie: managerCookie })).status, 200)
  assert.deepEqual(allRows(), [])
})

test('a deal has no invoices after its only one is deleted', async () => {
  const deal = newDeal()
  const { data } = (await post(talentsBody(deal))).body
  assert.equal(dealHasInvoices(deal.id), true)
  assert.equal((await call('DELETE', `/${data.id}`)).status, 200)
  assert.equal(dealHasInvoices(deal.id), false)
})

test('DELETE on an unknown, non-numeric or already deleted id returns 404', async () => {
  const { data } = (await post(talentsBody(newDeal()))).body
  assert.equal((await call('DELETE', `/${data.id}`)).status, 200)
  for (const id of [999999, 'abc', data.id]) {
    const res = await call('DELETE', `/${id}`)
    assert.equal(res.status, 404)
    assert.deepEqual(res.body, { data: null, error: 'Invoice not found' })
  }
})


const addClosure = (deal, overrides = {}) =>
  getDb()
    .prepare(
      `INSERT INTO month_closures (
         deal_id, month, streamer, brand, currency, profit, correction, revenue_recipient
       ) VALUES (
         @deal_id, @month, @streamer, @brand, @currency, @profit, @correction, @revenue_recipient
       )`,
    )
    .run({
      deal_id: deal.id,
      month: '2026-11',
      streamer: 'Closed Streamer',
      brand: 'Closed Brand',
      currency: 'EUR',
      profit: 100,
      correction: 0,
      revenue_recipient: 'client',
      ...overrides,
    }).lastInsertRowid

const closureBody = (month_closure_id, overrides) => ({
  month_closure_id,
  receiver: 'talents',
  payment_type: 'bank',
  amount: 10,
  ...overrides,
})

const postClosure = (body, options) => call('POST', '/month-closures', { body, ...options })

async function assertClosureRejected(body, error) {
  const before = allRows()
  const res = await postClosure(body)
  assert.equal(res.status, 400, JSON.stringify(body))
  assert.deepEqual(res.body, { data: null, error })
  assert.deepEqual(allRows(), before)
}

const closureRow = async id => {
  const res = await fetch(`${origin}/api/month-closures`, { headers: { cookie: adminCookie } })
  return (await res.json()).data.for_invoice.find(row => row.id === id)
}

test('the migration keeps the existing invoice and adds the closure columns', () => {
  assert.deepEqual(migratedRows, [
    { ...oldRow, month_closure_id: null, month: null, section: null, status: 'generated' },
  ])
  const indexes = getDb().pragma('index_list(invoices)').map(index => index.name)
  assert.ok(indexes.includes('idx_invoices_month_closure'))
})

test('a closure invoice needs a session, and a manager can generate one', async () => {
  const id = addClosure(newDeal())
  const anonymous = await postClosure(closureBody(id), { cookie: null })
  assert.equal(anonymous.status, 401)
  assert.equal(anonymous.body.data, null)
  assert.deepEqual(allRows(), [])
  assert.equal((await postClosure(closureBody(id), { cookie: managerCookie })).status, 201)
})

test("a closure invoice stores the closed month's data for both receivers", async () => {
  const own = createBrand(validateBrand(BRAND).value)
  const deal = newDeal({ brand_id: own.id, fix_fee: null })
  const id = addClosure(deal)
  // A later change to, or loss of, the brand's currency does not matter.
  for (const currency of ['USD', null]) {
    getDb().prepare('UPDATE brands SET currency = ? WHERE id = ?').run(currency, own.id)
    for (const [body, receiver, payment_type, details] of [
      [{ receiver: 'streamer', payment_method_id: cryptoMethod.id }, 'streamer', 'crypto', CRYPTO],
      [{ receiver: 'talents', payment_type: 'bank' }, 'talents', 'bank', TALENTS_BANK],
    ]) {
      const res = await postClosure({ month_closure_id: id, amount: 10, ...body })
      assert.equal(res.status, 201, JSON.stringify(res.body))
      const { id: invoiceId, number, created_at, ...fields } = res.body.data
      assert.deepEqual(fields, {
        source: 'month_closure',
        section: null,
        status: 'generated',
        deal_id: deal.id,
        month_closure_id: id,
        month: '2026-11',
        streamer: 'Closed Streamer',
        brand: 'Closed Brand',
        receiver,
        payment_type,
        amount: 10,
        currency: 'EUR',
      })
      const { data } = (await call('GET', `/${invoiceId}`)).body
      assert.equal(data.company_name, BRAND.company_name)
      assert.equal(data.company_address, BRAND.company_address)
      assert.equal(data.tax_id, BRAND.tax_id)
      assert.deepEqual(data.payment_details, details)
    }
  }
})

test("partial closure invoices reach exactly 0, and deleting one returns its amount", async () => {
  const error = 'Invoice Amount cannot be more than the available amount'
  const id = addClosure(newDeal(), { profit: 0.4, correction: -0.1 })
  await assertClosureRejected(closureBody(id, { amount: 0.31 }), error)
  assert.equal((await postClosure(closureBody(id, { amount: 0.1 }))).status, 201)
  const second = (await postClosure(closureBody(id, { amount: 0.2 }))).body.data
  let row = await closureRow(id)
  assert.deepEqual([row.invoiced, row.balance], [0.3, 0])
  await assertClosureRejected(closureBody(id, { amount: 0.01 }), error)

  assert.equal((await call('DELETE', `/${second.id}`)).status, 200)
  row = await closureRow(id)
  assert.deepEqual([row.invoiced, row.balance], [0.1, 0.2])
})

test('each closure error is reported', async () => {
  const deal = newDeal()
  const id = Number(addClosure(deal))
  for (const month_closure_id of [undefined, null, 1.5, String(id)]) {
    await assertClosureRejected(closureBody(month_closure_id), 'Choose a closed month')
  }
  await assertClosureRejected(closureBody(999999), 'Closed month not found')
  for (const [month, correction] of [['2026-10', -100], ['2026-09', -100.01]]) {
    await assertClosureRejected(
      closureBody(addClosure(deal, { month, correction })),
      'This closed month has no amount to invoice',
    )
  }

  const incomplete = createBrand(validateBrand(BRAND).value)
  getDb()
    .prepare('UPDATE brands SET company_name = NULL, tax_id = NULL WHERE id = ?')
    .run(incomplete.id)
  await assertClosureRejected(
    closureBody(addClosure(newDeal({ brand_id: incomplete.id }))),
    'Add these to the brand first: Company Name, Tax ID',
  )
})

test('a closed month that Talents takes the revenue of cannot be invoiced here', async () => {
  const id = addClosure(newDeal(), { revenue_recipient: 'talents' })
  await assertClosureRejected(
    closureBody(id),
    'Talents takes the revenue of this closed month. Invoice it in Our Invoices.',
  )
  assert.deepEqual(allRows(), [])
})

test('closure and fix fee balances are independent', async () => {
  const deal = newDeal()
  const id = addClosure(deal)
  assert.equal((await postClosure(closureBody(id))).status, 201)
  assert.equal((await listedDeal(deal)).balance, 1000)
  assert.equal((await closureRow(id)).balance, 90)

  assert.equal((await post(talentsBody(deal))).status, 201)
  assert.equal((await listedDeal(deal)).balance, 900)
  assert.equal((await closureRow(id)).balance, 90)
})

const move = (id, from, to, options) =>
  call('PUT', `/${id}/status`, { body: { from, to }, ...options })

async function assertNotMoved(res, status, error) {
  assert.equal(res.status, status)
  assert.deepEqual(res.body, { data: null, error })
}

test('moving without a cookie returns 401, and a manager may move an invoice', async () => {
  const invoice = (await post(talentsBody(newDeal()))).body.data
  const res = await move(invoice.id, 'generated', 'sent', { cookie: null })
  assert.equal(res.status, 401)
  assert.equal(res.body.data, null)
  assert.equal(allRows()[0].status, 'generated')

  const moved = await move(invoice.id, 'generated', 'sent', { cookie: managerCookie })
  assert.equal(moved.status, 200)
  assert.equal(moved.body.data.status, 'sent')
})

test('an invoice moves to sent, to received and back one step at a time', async () => {
  const invoice = (await post(talentsBody(newDeal()))).body.data
  let from = 'generated'
  for (const to of ['sent', 'received', 'sent', 'generated']) {
    const res = await move(invoice.id, from, to)
    assert.equal(res.status, 200, res.body.error)
    assert.deepEqual(res.body, { data: { ...invoice, status: to }, error: null })
    assert.deepEqual((await call('GET', '')).body.data, [res.body.data])
    from = to
  }
})

test('a move that is not allowed returns 400', async () => {
  const invoice = (await post(talentsBody(newDeal()))).body.data
  const before = allRows()
  for (const [from, to] of [
    ['generated', 'received'],
    ['received', 'generated'],
    ['sent', 'sent'],
    ['generated', 'paid'],
    ['toString', 'sent'],
    [['generated'], 'sent'],
  ]) {
    await assertNotMoved(await move(invoice.id, from, to), 400, 'Choose where to move this invoice')
  }
  const res = await call('PUT', `/${invoice.id}/status`)
  await assertNotMoved(res, 400, 'Choose where to move this invoice')
  assert.deepEqual(allRows(), before)
})

test('moving an unknown or non-numeric id returns 404', async () => {
  for (const id of [999999, 'abc']) {
    await assertNotMoved(await move(id, 'generated', 'sent'), 404, 'Invoice not found')
  }
})

test('moving from a status the invoice no longer has returns 409', async () => {
  const invoice = (await post(talentsBody(newDeal()))).body.data
  const before = allRows()
  const res = await move(invoice.id, 'sent', 'received')
  await assertNotMoved(res, 409, 'This invoice has already been moved. Refresh the page.')
  assert.deepEqual(allRows(), before)
})

test('a sent or received invoice cannot be deleted until it is moved back', async () => {
  const { data } = (await post(talentsBody(newDeal()))).body
  const error = 'This invoice has been sent and cannot be deleted. Move it back to Invoices first.'
  const assertKept = async () => {
    const res = await call('DELETE', `/${data.id}`)
    assert.equal(res.status, 409)
    assert.deepEqual(res.body, { data: null, error })
    assert.equal(allRows().length, 1)
  }

  await move(data.id, 'generated', 'sent')
  await assertKept()
  await move(data.id, 'sent', 'received')
  await assertKept()
  await move(data.id, 'received', 'sent')
  await move(data.id, 'sent', 'generated')
  assert.equal((await call('DELETE', `/${data.id}`)).status, 200)
  assert.deepEqual(allRows(), [])
})
