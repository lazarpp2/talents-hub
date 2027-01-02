import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-revenue-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')
const { createClient, validateClient } = await import('../services/clients.service.js')
const { createBrand, validateBrand } = await import('../services/brands.service.js')
const { createDeal, validateDeal } = await import('../services/deals.service.js')
const { createPaymentMethod, validatePaymentMethod } = await import(
  '../services/clientPaymentMethods.service.js'
)
const { saveBank, validateBank } = await import('../services/paymentDetails.service.js')
const { closableMonths, closeMonth, getClosableMonth } = await import(
  '../services/monthClosures.service.js'
)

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
const BANK = { company: 'Talents Ltd', iban: 'GB82 WEST 1234 5698 7654 32' }
const STREAMER_BANK = { iban: 'DE89 3704 0044 0532 0130 00' }
// Taken from the service, so the tests do not expire.
const [MONTH, EARLIER_MONTH] = closableMonths()

const realFetch = globalThis.fetch

let server
let origin
let cookie
// Two clients, each with its own payment method.
let first
let second
let acme
// The fake iGsuite: each token is answered with its profit.
let profits

async function fakeFetch(input, init) {
  const url = new URL(input)
  if (url.origin === origin) return realFetch(input, init)
  const token = init.headers.Authorization.replace('Bearer ', '')
  const data = [{ brandName: 'Acme', ttlCost: profits.get(token) }]
  return Response.json({ data, meta: { lastPage: 1 } })
}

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
  acme = createBrand(
    validateBrand({
      brand: 'Acme',
      base_url: 'https://brand.example.com/',
      main_geos: ['US'],
      payment_type: 'bank',
      currency: 'USD',
      company_name: 'Acme Ltd',
      company_address: '1 Main Street',
      tax_id: 'TAX-1',
    }).value,
  ).id
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
  globalThis.fetch = fakeFetch
})

beforeEach(() => {
  for (const table of [
    'deal_accumulations',
    'deal_invoices',
    'revenue_closures',
    'month_closures',
    'deals',
  ]) {
    getDb().prepare(`DELETE FROM ${table}`).run()
  }
  profits = new Map()
})

after(() => {
  globalThis.fetch = realFetch
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

const dealBody = ({ client = first, revenue = 'client', token = 'token-0' } = {}) => ({
  client_id: client.id,
  brand_id: acme,
  payment_recipient: revenue === 'talents' ? 'talents' : 'streamer',
  payment_method_id: revenue === 'talents' ? null : client.method,
  revenue_recipient: revenue,
  base_url: 'https://igs.example.com/',
  api_token: token,
})

// Each deal has its own account, so its profit is its own.
function addDeal({ profit = 250, ...options } = {}) {
  const token = `token-${profits.size + 1}`
  profits.set(token, profit)
  return createDeal(validateDeal(dealBody({ ...options, token })).value).id
}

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
  // Talents' share is for the lists only: no invoice response carries it.
  const invoiceResponse =
    url.startsWith('/api/deal-invoices') || (method === 'POST' && url.endsWith('/invoices'))
  if (invoiceResponse) assert.ok(!text.includes('talents_share'), text)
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

async function assertRefused(url, body, status, error) {
  const res = await call('POST', url, body)
  assert.equal(res.status, status, res.text)
  assert.deepEqual(res.body, { data: null, error })
}

const CLOSURES = '/api/revenue/month-closures'
const ACCUMULATE = '/api/revenue/month-closures/accumulate'
const INVOICE = '/api/revenue/month-closures/invoices'
const ACCUMULATED = '/api/revenue/accumulated'
const GROUP_INVOICE = '/api/revenue/accumulated/invoices'
const TOO_MUCH = 'Invoice Amount cannot be more than the available amount'

// Closes one deal's month and gives back the closure's id.
async function closeDeal(deal_id, { profit = 250, correction = 0, month = MONTH } = {}) {
  await post(CLOSURES, { month, rows: [{ deal_id, profit, correction }] })
  return getDb().prepare('SELECT MAX(id) FROM revenue_closures').pluck().get()
}

const talentsInvoice = (closure_id, amount) => ({
  closure_id,
  receiver: 'talents',
  payment_type: 'bank',
  amount,
})

const talentsGroup = amount => ({
  brand_id: acme,
  currency: 'USD',
  receiver: 'talents',
  payment_type: 'bank',
  amount,
})

const deals = async () => (await get(CLOSURES)).deals
const count = table => getDb().prepare(`SELECT COUNT(*) FROM ${table}`).pluck().get()

test('every route needs a session', async () => {
  for (const [method, url] of [
    ['GET', CLOSURES],
    ['GET', `${CLOSURES}/months`],
    ['GET', `${CLOSURES}/months/${MONTH}`],
    ['POST', CLOSURES],
    ['POST', ACCUMULATE],
    ['POST', INVOICE],
    ['GET', ACCUMULATED],
    ['POST', GROUP_INVOICE],
  ]) {
    const res = await call(method, url, method === 'POST' ? {} : undefined, null)
    assert.equal(res.status, 401, `${method} ${url}`)
  }
})

test('a month closed in the old flow is open again, and closing writes only revenue_closures', async () => {
  const id = addDeal()
  await post('/api/month-closures', { month: MONTH, rows: [{ deal_id: id, profit: 250 }] })
  const old = await get('/api/month-closures')

  assert.deepEqual(await get(`${CLOSURES}/months`), closableMonths())
  const month = await get(`${CLOSURES}/months/${MONTH}`)
  assert.deepEqual([month.open, month.closed_count, month.rows[0].deal_id], [true, 0, id])
  assert.deepEqual(await get(CLOSURES), { months: [], deals: [] })

  await closeDeal(id)
  assert.deepEqual([count('revenue_closures'), count('month_closures')], [1, 1])
  assert.deepEqual(await get('/api/month-closures'), old)
  const after = await get(`${CLOSURES}/months/${MONTH}`)
  assert.deepEqual([after.open, after.closed_count], [false, 1])
  await assertRefused(
    CLOSURES,
    { month: MONTH, rows: [{ deal_id: id, profit: 250 }] },
    409,
    'Tyler · Acme is already closed for this month.',
  )
  await assertRefused(CLOSURES, { month: 'abc' }, 400, 'Choose a month')
})

test('only the two closure tables are allowed', async () => {
  await assert.rejects(getClosableMonth(MONTH, 'deals'), /Unknown closures table/)
  await assert.rejects(closeMonth({ month: MONTH, rows: [] }, 'deals'), /Unknown closures table/)
})

test('months and deals are totalled with 10% rounded to cents', async () => {
  const client = addDeal({ profit: 100.05 })
  const talents = addDeal({ client: second, revenue: 'talents', profit: 50 })
  await closeDeal(client, { profit: 100.05 })
  await closeDeal(talents, { profit: 50, correction: -10 })

  const { months, deals: rows } = await get(CLOSURES)
  assert.deepEqual(months, [
    {
      month: MONTH,
      currency: 'USD',
      profit: 150.05,
      corrections: -10,
      remaining: 140.05,
      talents_share: 14.01,
    },
  ])
  const [newer, older] = rows
  const { id, created_at, ...fields } = newer
  assert.ok(id > older.id && created_at)
  assert.deepEqual(fields, {
    deal_id: talents,
    client_id: second.id,
    username: 'shroud',
    streamer: 'Mike',
    brand_id: acme,
    brand: 'Acme',
    currency: 'USD',
    month: MONTH,
    amount: 40,
    talents_share: 4,
    receiver: 'talents',
    payment_method_id: null,
    invoiced: 0,
    accumulated: 0,
    balance: 40,
    missing_brand_fields: [],
  })
  assert.deepEqual(
    [older.amount, older.talents_share, older.receiver, older.payment_method_id],
    [100.05, 10.01, 'streamer', first.method],
  )
})

test('negative and zero amounts cannot be invoiced or accumulated', async () => {
  const id = addDeal({ revenue: 'talents' })
  for (const [month, correction] of [
    [MONTH, -250],
    [EARLIER_MONTH, -300],
  ]) {
    const closure = await closeDeal(id, { month, correction })
    await assertRefused(
      INVOICE,
      talentsInvoice(closure, 1),
      400,
      'This closed month has no amount to invoice',
    )
    await assertRefused(
      ACCUMULATE,
      { closure_id: closure },
      400,
      'This closed month has no balance to accumulate',
    )
  }
  assert.deepEqual([count('deal_invoices'), count('deal_accumulations')], [0, 0])
})

test('a partial invoice and then the rest accumulated spend the month once', async () => {
  const closure = await closeDeal(addDeal({ revenue: 'talents' }))
  for (const url of [ACCUMULATE, INVOICE]) {
    await assertRefused(url, {}, 400, 'Choose a closed month')
    await assertRefused(url, { closure_id: 999999 }, 404, 'Closed month not found')
  }
  await assertRefused(
    INVOICE,
    { closure_id: closure, receiver: 'streamer', payment_method_id: first.method, amount: 1 },
    400,
    'The receiver does not match the deal',
  )

  const invoice = await post(INVOICE, talentsInvoice(closure, 100))
  assert.deepEqual(
    [invoice.kind, invoice.grouped, invoice.month, invoice.amount],
    ['revenue', false, MONTH, 100],
  )
  await assertRefused(INVOICE, talentsInvoice(closure, 150.01), 400, TOO_MUCH)
  assert.deepEqual(await post(ACCUMULATE, { closure_id: closure }), { closure_id: closure })
  const [row] = await deals()
  assert.deepEqual([row.invoiced, row.accumulated, row.balance], [100, 150, 0])
  await assertRefused(INVOICE, talentsInvoice(closure, 0.01), 400, TOO_MUCH)
  const stored = getDb().prepare('SELECT * FROM deal_accumulations').get()
  assert.deepEqual(
    [stored.closure_id, stored.source_created_at, stored.amount],
    [closure, row.created_at, 150],
  )
})

test('a Talents revenue month is invoiced to Talents at the full amount', async () => {
  const closure = await closeDeal(addDeal({ revenue: 'talents' }))
  const invoice = await post(INVOICE, talentsInvoice(closure, 250))
  assert.equal(invoice.amount, 250)
  const detail = await call('GET', `/api/deal-invoices/${invoice.id}`)
  assert.deepEqual(
    [detail.body.data.amount, detail.body.data.payment_details.company],
    [250, 'Talents Ltd'],
  )
  assert.ok(!detail.text.includes('talents_share'))
})

test('Talents amounts of a brand are one group, each client has its own, and a group settles', async () => {
  for (const client of [first, second]) {
    for (const revenue of ['talents', 'client']) {
      const closure = await closeDeal(addDeal({ client, revenue, profit: 100.05 }), {
        profit: 100.05,
      })
      await post(ACCUMULATE, { closure_id: closure })
    }
  }
  const rows = await get(ACCUMULATED)
  assert.deepEqual(
    rows.map(row => [row.receiver, row.client_id, row.amount, row.talents_share]),
    [
      ['streamer', second.id, 100.05, 10.01],
      ['streamer', first.id, 100.05, 10.01],
      ['talents', null, 200.1, 20.01],
    ],
  )
  // Fix Fees has its own accumulated totals.
  assert.deepEqual(await get('/api/fix-fees/accumulated'), [])

  const own = await post(GROUP_INVOICE, {
    brand_id: acme,
    client_id: second.id,
    currency: 'USD',
    receiver: 'streamer',
    payment_method_id: second.method,
    amount: 100.05,
  })
  assert.deepEqual([own.kind, own.grouped, own.streamer], ['revenue', true, 'Mike'])

  await post(GROUP_INVOICE, talentsGroup(200))
  await assertRefused(GROUP_INVOICE, talentsGroup(0.11), 400, TOO_MUCH)
  const last = await post(GROUP_INVOICE, talentsGroup(0.1))
  assert.deepEqual(
    (await get(ACCUMULATED)).map(row => row.client_id),
    [first.id],
  )
  const settled = getDb()
    .prepare("SELECT DISTINCT settled_by FROM deal_accumulations WHERE receiver = 'talents'")
    .pluck()
    .all()
  assert.deepEqual(settled, [last.id])
})

test('a deal closed in Revenue cannot be deleted or moved to another client', async () => {
  const id = addDeal()
  await closeDeal(id)
  const deleted = await call('DELETE', `/api/deals/${id}`)
  assert.deepEqual(
    [deleted.status, deleted.body.error],
    [409, 'This deal is used in Revenue or Fix Fees and cannot be deleted.'],
  )
  const moved = await call('PUT', `/api/deals/${id}`, dealBody({ client: second }))
  assert.deepEqual(
    [moved.status, moved.body.error],
    [409, 'This deal is used in Revenue or Fix Fees, so its client and brand cannot be changed.'],
  )
})
