import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-talents-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')
const { createClient, validateClient } = await import('../services/clients.service.js')
const { createBrand, updateBrand, validateBrand } = await import('../services/brands.service.js')
const { createDeal, validateDeal } = await import('../services/deals.service.js')
const { createPaymentMethod, validatePaymentMethod } = await import(
  '../services/clientPaymentMethods.service.js'
)
const { saveBank, validateBank } = await import('../services/paymentDetails.service.js')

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
// Only the bank details are saved, so crypto stays not filled in.
const BANK = { company: 'Talents Ltd', iban: 'GB82 WEST 1234 5698 7654 32' }
const STREAMER_BANK = { iban: 'DE89 3704 0044 0532 0130 00' }

const brandBody = (brand, extra) => ({
  brand,
  base_url: 'https://brand.example.com/',
  main_geos: ['US'],
  payment_type: 'bank',
  currency: 'USD',
  company_name: `${brand} Ltd`,
  company_address: '1 Main Street',
  tax_id: 'TAX-1',
  ...extra,
})

let server
let origin
let cookie
// Two clients, each with its own payment method.
let first
let second
let acme

before(async () => {
  const { lastInsertRowid } = getDb()
    .prepare('INSERT INTO users (email, role) VALUES (?, ?)')
    .run('manager@example.com', 'manager')
  const token = jwt.sign({ userId: lastInsertRowid, purpose: 'session' }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
  })
  cookie = `token=${token}`
  saveBank(validateBank(BANK).value)
  const addClient = extra => {
    const client = createClient(validateClient({ ...CLIENT, ...extra }).value)
    const method = validatePaymentMethod('bank', STREAMER_BANK).value
    return { id: client.id, method: createPaymentMethod(client.id, 'bank', method).id }
  }
  first = addClient()
  second = addClient({ username: 'shroud', streamer: 'Mike' })
  acme = addBrand('Acme')
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
})

beforeEach(() => {
  getDb().exec(`
    UPDATE deal_accumulations SET settled_by = NULL;
    UPDATE deal_invoices SET settled_by = NULL, talents_invoice_id = NULL;
    DELETE FROM deal_accumulations;
    DELETE FROM deal_invoices;
    DELETE FROM talents_invoices;
    DELETE FROM revenue_closures;
    DELETE FROM deals;
  `)
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

function addBrand(brand) {
  return createBrand(validateBrand(brandBody(brand)).value).id
}

const editBrand = (id, brand, extra) =>
  updateBrand(id, validateBrand(brandBody(brand, extra)).value)

const addDeal = ({ client = first, fix_fee = 1000, brand_id = acme } = {}) =>
  createDeal(
    validateDeal({
      client_id: client.id,
      brand_id,
      fix_fee,
      revenue_recipient: 'client',
      payment_recipient: 'talents',
      payment_method_id: null,
    }).value,
  ).id

async function call(method, url, body, session = cookie) {
  const res = await fetch(`${origin}${url}`, {
    method,
    headers: {
      ...(session && { cookie: session }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, text, body: JSON.parse(text) }
}

async function get(url) {
  const res = await call('GET', url)
  assert.equal(res.status, 200, res.text)
  return res.body.data
}

async function post(url, body) {
  const res = await call('POST', url, body)
  assert.equal(res.status, 201, res.text)
  return res.body.data
}

async function assertRefused(url, body, status, error, method = 'POST') {
  const res = await call(method, url, body)
  assert.equal(res.status, status, res.text)
  assert.deepEqual(res.body, { data: null, error })
}

const ACCUMULATE = '/api/fix-fees/deals/accumulate'
const INVOICE = '/api/fix-fees/deals/invoices'
const GROUP_INVOICE = '/api/fix-fees/accumulated/invoices'
const REVENUE_INVOICE = '/api/revenue/month-closures/invoices'
const CLIENTS = '/api/talents/balance/clients'
const BRANDS = '/api/talents/balance/brands'
const TALENTS = '/api/talents/invoices'
const MOVED = 'This invoice has already been moved. Refresh the page.'
const CHANGED = 'The available balance has changed. Refresh the page.'

const dealInvoice = (deal_id, amount) =>
  post(INVOICE, { deal_id, receiver: 'talents', payment_type: 'bank', amount })

const invoiced = (amount, options) => dealInvoice(addDeal({ fix_fee: amount, ...options }), amount)

const groupInvoice = amount =>
  post(GROUP_INVOICE, {
    brand_id: acme,
    currency: 'USD',
    receiver: 'talents',
    payment_type: 'bank',
    amount,
  })

const request = (amount, extra) => ({
  brand_id: acme,
  currency: 'USD',
  amount,
  payment_type: 'bank',
  ...extra,
})

const move = (id, from, to) => call('PUT', `${TALENTS}/${id}/status`, { from, to })

const balances = async () => [await get(CLIENTS), await get(BRANDS)]

const clientAmounts = async () =>
  (await get(CLIENTS)).map(row => [row.client_id, row.client_revenue, row.talents_share])

const coveredCount = () =>
  getDb()
    .prepare('SELECT COUNT(*) FROM deal_invoices WHERE talents_invoice_id IS NOT NULL')
    .pluck()
    .get()

test('every route needs a session, and a manager may use them', async () => {
  for (const [method, url] of [
    ['GET', CLIENTS],
    ['GET', BRANDS],
    ['GET', TALENTS],
    ['GET', `${TALENTS}/1`],
    ['POST', TALENTS],
    ['PUT', `${TALENTS}/1/status`],
  ]) {
    const res = await call(method, url, method === 'GET' ? undefined : {}, null)
    assert.equal(res.status, 401, `${method} ${url}`)
    assert.equal(res.body.data, null)
  }
  // The session these tests use is a manager's.
  await invoiced(100)
  const { id } = await post(TALENTS, request(10))
  for (const url of [CLIENTS, BRANDS, TALENTS, `${TALENTS}/${id}`]) await get(url)
  assert.equal((await move(id, 'requested', 'paid')).status, 200)
})

test('nothing counts until it is invoiced', async () => {
  const id = addDeal()
  assert.deepEqual(await balances(), [[], []])
  await post(ACCUMULATE, { deal_id: id })
  assert.deepEqual(await balances(), [[], []])
})

test('Fix Fee and Revenue are two client rows and one brand row, at 10% also for Talents', async () => {
  const id = addDeal({ fix_fee: 100 })
  await dealInvoice(id, 100)
  const { lastInsertRowid } = getDb()
    .prepare(
      `INSERT INTO revenue_closures (
         deal_id, month, streamer, brand, currency, profit, revenue_recipient
       ) VALUES (?, '2026-01', 'Tyler', 'Acme', 'USD', 250.5, 'talents')`,
    )
    .run(id)
  await post(REVENUE_INVOICE, {
    closure_id: Number(lastInsertRowid),
    receiver: 'talents',
    payment_type: 'bank',
    amount: 250.5,
  })

  const client = { client_id: first.id, username: 'ninja', streamer: 'Tyler', currency: 'USD' }
  assert.deepEqual(await get(CLIENTS), [
    { ...client, kind: 'fix_fee', client_revenue: 100, talents_share: 10 },
    { ...client, kind: 'revenue', client_revenue: 250.5, talents_share: 25.05 },
  ])
  assert.deepEqual(await get(BRANDS), [
    {
      brand_id: acme,
      brand: 'Acme',
      currency: 'USD',
      client_revenue: 350.5,
      amount: 35.05,
      missing_brand_fields: [],
    },
  ])
})

test('generated, sent and received invoices all count', async () => {
  await invoiced(100)
  const sent = await invoiced(200)
  const received = await invoiced(300)
  for (const [invoice, steps] of [
    [sent, ['sent']],
    [received, ['sent', 'received']],
  ]) {
    let from = 'generated'
    for (const to of steps) {
      const res = await call('PUT', `/api/deal-invoices/${invoice.id}/status`, { from, to })
      assert.equal(res.status, 200, res.text)
      from = to
    }
  }
  assert.deepEqual(await clientAmounts(), [[first.id, 600, 60]])
  assert.equal((await get(BRANDS))[0].amount, 60)
})

test('two currencies of one brand are two rows and are invoiced apart', async () => {
  const brand_id = addBrand('Duo')
  await invoiced(100, { brand_id })
  editBrand(brand_id, 'Duo', { currency: 'EUR' })
  await invoiced(200, { brand_id })

  const rows = async url => (await get(url)).map(row => [row.currency, row.client_revenue])
  const both = [
    ['EUR', 200],
    ['USD', 100],
  ]
  assert.deepEqual(await rows(BRANDS), both)
  assert.deepEqual(await rows(CLIENTS), both)

  const invoice = await post(TALENTS, request(20, { brand_id, currency: 'EUR' }))
  assert.deepEqual([invoice.currency, invoice.amount], ['EUR', 20])
  assert.deepEqual(await rows(BRANDS), [['USD', 100]])
  assert.deepEqual(await rows(CLIENTS), [['USD', 100]])
  await post(TALENTS, request(10, { brand_id }))
  assert.deepEqual(await balances(), [[], []])
})

test('a grouped invoice is split by client in the order of the accumulations', async () => {
  await post(ACCUMULATE, { deal_id: addDeal({ fix_fee: 600 }) })
  await post(ACCUMULATE, { deal_id: addDeal({ client: second, fix_fee: 400 }) })
  assert.deepEqual(await balances(), [[], []])

  await groupInvoice(700)
  assert.deepEqual(await clientAmounts(), [
    [second.id, 100, 10],
    [first.id, 600, 60],
  ])
  const invoice = await post(TALENTS, request(70))
  assert.equal(invoice.streamer, 'Tyler, Mike')
  assert.deepEqual(await balances(), [[], []])

  await groupInvoice(300)
  assert.deepEqual(await clientAmounts(), [[second.id, 300, 30]])
})

test('a generated invoice is requested, keeps what it was made with and starts a new balance', async () => {
  const brand_id = addBrand('Keep')
  await invoiced(500, { brand_id })
  const res = await call('POST', TALENTS, request(50, { brand_id }))
  assert.equal(res.status, 201, res.text)
  const invoice = res.body.data
  assert.match(invoice.number, /^TR-\d{5}$/)
  assert.equal(invoice.status, 'requested')
  assert.deepEqual([invoice.client_revenue, invoice.amount], [500, 50])
  assert.ok(!res.text.includes('payment_details'))
  const list = await call('GET', TALENTS)
  assert.deepEqual(list.body.data, [invoice])
  assert.ok(!list.text.includes('payment_details'))

  const single = await call('GET', `${TALENTS}/${invoice.id}`)
  assert.equal(single.headers.get('cache-control'), 'no-store')
  assert.equal(single.body.data.company_name, 'Keep Ltd')
  assert.equal(single.body.data.payment_details.company, 'Talents Ltd')

  editBrand(brand_id, 'Renamed', { company_name: 'Other Ltd', tax_id: 'TAX-2' })
  assert.deepEqual(await get(`${TALENTS}/${invoice.id}`), single.body.data)

  await invoiced(80, { brand_id })
  assert.deepEqual(await clientAmounts(), [[first.id, 80, 8]])
  assert.deepEqual(
    (await get(BRANDS)).map(row => [row.client_revenue, row.amount]),
    [[80, 8]],
  )
})

test('generating refuses in order and covers nothing', async () => {
  const brand_id = addBrand('Order')
  // 10% of 0.04 rounds to 0.
  await invoiced(0.04, { brand_id })
  const bad = { brand_id, amount: 999, payment_type: 'cash' }

  for (const body of [
    {},
    request(0, { brand_id: String(brand_id) }),
    request(0, { brand_id, currency: undefined }),
  ]) {
    await assertRefused(TALENTS, body, 400, 'Choose a brand')
  }
  for (const body of [
    request(999, { ...bad, currency: 'EUR' }),
    request(999, { ...bad, brand_id: 999999 }),
  ]) {
    await assertRefused(TALENTS, body, 404, 'This brand has no available balance')
  }
  for (const amount of [999, '0', undefined]) {
    await assertRefused(TALENTS, request(amount, bad), 409, CHANGED)
  }
  await assertRefused(
    TALENTS,
    request(0, { brand_id, payment_type: 'cash' }),
    400,
    'This brand has no amount to invoice',
  )

  await invoiced(100, { brand_id })
  const setCompany = value =>
    getDb().prepare('UPDATE brands SET company_name = ? WHERE id = ?').run(value, brand_id)
  setCompany(null)
  await assertRefused(
    TALENTS,
    request(10, { brand_id, payment_type: 'cash' }),
    400,
    'Add these to the brand first: Company Name',
  )
  setCompany('Order Ltd')
  await assertRefused(
    TALENTS,
    request(10, { brand_id, payment_type: 'cash' }),
    400,
    'Choose Crypto or Bank',
  )
  await assertRefused(
    TALENTS,
    request(10, { brand_id, payment_type: 'crypto' }),
    400,
    'The Talents payment details are not filled in',
  )

  assert.deepEqual(await get(TALENTS), [])
  assert.equal(coveredCount(), 0)
})

test('a requested invoice can be paid, and paid is final', async () => {
  await invoiced(100)
  const { id } = await post(TALENTS, request(10))
  const res = await move(id, 'requested', 'paid')
  assert.deepEqual([res.status, res.body], [200, { data: { id }, error: null }])
  assert.deepEqual(await balances(), [[], []])

  const url = `${TALENTS}/${id}/status`
  for (const to of ['paid', 'balance']) {
    await assertRefused(url, { from: 'requested', to }, 409, MOVED, 'PUT')
  }
  for (const to of ['requested', 'balance']) {
    await assertRefused(url, { from: 'paid', to }, 400, 'Choose where to move this invoice', 'PUT')
  }
  assert.deepEqual(
    (await get(TALENTS)).map(row => [row.id, row.status]),
    [[id, 'paid']],
  )
  assert.equal(coveredCount(), 1)
  assert.deepEqual(await balances(), [[], []])
})

test('Return to Balance deletes the invoice and restores the same rows', async () => {
  await invoiced(100.05)
  await invoiced(333.33, { client: second })
  const before = await balances()
  const { id } = await post(TALENTS, request(43.34))
  assert.deepEqual(await balances(), [[], []])

  assert.equal((await move(id, 'requested', 'balance')).status, 200)
  assert.deepEqual(await balances(), before)
  assert.deepEqual(await get(TALENTS), [])
  assert.equal(coveredCount(), 0)

  const body = { from: 'requested', to: 'balance' }
  for (const unknown of [id, 999999, 'abc']) {
    await assertRefused(`${TALENTS}/${unknown}/status`, body, 404, 'Invoice not found', 'PUT')
    await assertRefused(`${TALENTS}/${unknown}`, undefined, 404, 'Invoice not found', 'GET')
  }
})

test('a covered deal invoice can be deleted only after Return to Balance', async () => {
  const covered = await invoiced(100)
  const talents = await post(TALENTS, request(10))
  const url = `/api/deal-invoices/${covered.id}`
  await assertRefused(
    url,
    undefined,
    409,
    `This invoice is part of Talents invoice ${talents.number}. Return that one to Balance first.`,
    'DELETE',
  )
  assert.equal((await move(talents.id, 'requested', 'balance')).status, 200)
  assert.equal((await call('DELETE', url)).status, 200)
  assert.deepEqual(await balances(), [[], []])
})

// getDb() keeps the one database it opened, so the old table is opened in a process of its own.
test('an existing deal_invoices table gains talents_invoice_id and keeps its row', () => {
  const dbPath = path.join(tmpDir, 'old.db')
  const oldDb = new Database(dbPath)
  // The tables the old one references are created only by getDb().
  oldDb.pragma('foreign_keys = OFF')
  oldDb.exec(`
    CREATE TABLE deal_invoices (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      kind            TEXT NOT NULL,
      grouped         INTEGER NOT NULL DEFAULT 0,
      deal_id         INTEGER REFERENCES deals(id),
      closure_id      INTEGER REFERENCES revenue_closures(id),
      brand_id        INTEGER NOT NULL REFERENCES brands(id),
      client_id       INTEGER REFERENCES clients(id),
      receiver        TEXT NOT NULL,
      currency        TEXT NOT NULL,
      streamer        TEXT NOT NULL,
      brand           TEXT NOT NULL,
      company_name    TEXT,
      company_address TEXT,
      tax_id          TEXT,
      month           TEXT,
      payment_type    TEXT NOT NULL,
      payment_details TEXT NOT NULL,
      amount          REAL NOT NULL,
      status          TEXT NOT NULL DEFAULT 'generated',
      settled_by      INTEGER,
      created_at      TEXT DEFAULT (datetime('now'))
    );
    INSERT INTO deal_invoices (
      kind, brand_id, receiver, currency, streamer, brand, payment_type, payment_details, amount
    ) VALUES ('fix_fee', 1, 'talents', 'USD', 'Tyler', 'Acme', 'bank', '{}', 100)
  `)
  const original = oldDb.prepare('SELECT * FROM deal_invoices').get()
  oldDb.close()

  const script = `
    const { getDb } = await import(${JSON.stringify(new URL('../db/database.js', import.meta.url))})
    getDb()
  `
  for (const open of [1, 2]) {
    execFileSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, DB_PATH: dbPath },
    })
    const migrated = new Database(dbPath)
    assert.deepEqual(
      migrated.prepare('SELECT * FROM deal_invoices').all(),
      [{ ...original, talents_invoice_id: null }],
      `open ${open}`,
    )
    migrated.close()
  }
})
