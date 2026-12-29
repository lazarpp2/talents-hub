import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-comparison-'))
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
const { comparisonPeriods } = await import('../services/comparison.service.js')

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

const BASE_URL = 'https://igs.example.com/some/path'
const TOKEN = 'secret-token-123'
const OTHER_TOKEN = 'secret-token-456'

const igsRow = (brandName, ftd, deposits) => ({ brandName, ftd, deposits })

const realFetch = globalThis.fetch

let server
let origin
let managerCookie
let ninja
let shroud
const brandIds = new Map()

// The fake iGsuite: each token's answer for each period, and every outside request made.
let accounts
let outside

// An account that answers one thing for this month and another for last month.
const account = (thisMonth, lastMonth) => ({ thisMonth, lastMonth })

async function fakeFetch(input, init) {
  const url = new URL(input)
  if (url.origin === origin) return realFetch(input, init)
  const token = init.headers.Authorization.replace('Bearer ', '')
  outside.push({ url, token })
  const isThisMonth = url.searchParams.get('start') === comparisonPeriods().this_month.start
  const answer = accounts[token]?.[isThisMonth ? 'thisMonth' : 'lastMonth'] ?? 401
  if (typeof answer === 'number') return new Response('{}', { status: answer })
  return Response.json({ data: answer, meta: { lastPage: 1 } })
}

before(async () => {
  const { lastInsertRowid } = getDb()
    .prepare('INSERT INTO users (email, role) VALUES (?, ?)')
    .run('manager@example.com', 'manager')
  const token = jwt.sign({ userId: lastInsertRowid, purpose: 'session' }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
  })
  managerCookie = `token=${token}`
  ninja = createClient(validateClient(CLIENT).value)
  shroud = createClient(validateClient({ ...CLIENT, username: 'shroud', streamer: 'Mike' }).value)
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
  globalThis.fetch = fakeFetch
})

beforeEach(() => {
  getDb().prepare('DELETE FROM deals').run()
  accounts = {}
  outside = []
})

after(() => {
  globalThis.fetch = realFetch
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

function brandId(brand, currency) {
  if (!brandIds.has(brand)) {
    const value = validateBrand({
      brand,
      base_url: 'https://brand.example.com/',
      main_geos: ['US'],
      payment_type: 'bank',
      currency,
    }).value
    brandIds.set(brand, createBrand(value).id)
  }
  return brandIds.get(brand)
}

function addDeal({
  brand = 'Acme',
  currency = 'USD',
  api_token = TOKEN,
  client = ninja,
} = {}) {
  const { value } = validateDeal({
    client_id: client.id,
    brand_id: brandId(brand, currency),
    payment_recipient: 'talents',
    revenue_recipient: 'client',
    base_url: BASE_URL,
    api_token,
  })
  return createDeal(value).id
}

async function get(cookie = managerCookie) {
  const res = await fetch(`${origin}/api/dashboard/comparison`, {
    headers: cookie ? { cookie } : {},
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, text, body: JSON.parse(text) }
}

async function comparison() {
  const res = await get()
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)
  return res.body.data
}

const row = (client, currency, this_month, last_month, difference, left_out = []) => ({
  client_id: client.id,
  username: client.username,
  streamer: client.streamer,
  currency,
  this_month,
  last_month,
  difference,
  left_out,
})

test('the periods are this month so far and the same days of last month', () => {
  for (const [today, thisMonth, lastMonth] of [
    ['2026-12-29', ['2026-12-01', '2026-12-29'], ['2026-11-01', '2026-11-29']],
    ['2026-03-31', ['2026-03-01', '2026-03-31'], ['2026-02-01', '2026-02-28']],
    ['2028-03-31', ['2028-03-01', '2028-03-31'], ['2028-02-01', '2028-02-29']],
    ['2026-01-15', ['2026-01-01', '2026-01-15'], ['2025-12-01', '2025-12-15']],
    ['2026-12-31', ['2026-12-01', '2026-12-31'], ['2026-11-01', '2026-11-30']],
  ]) {
    assert.deepEqual(
      comparisonPeriods(new Date(`${today}T23:30:00Z`)),
      {
        this_month: { start: thisMonth[0], end: thisMonth[1] },
        last_month: { start: lastMonth[0], end: lastMonth[1] },
      },
      today,
    )
  }
})

test('a session is needed, and without deals the lists are empty', async () => {
  const refused = await get(null)
  assert.equal(refused.status, 401)
  assert.equal(refused.body.data, null)

  const res = await get()
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.deepEqual(res.body, {
    data: { ...comparisonPeriods(), ftd: [], deposits: [], not_connected: 0 },
    error: null,
  })
  assert.equal(outside.length, 0)
})

test('both date ranges reach iGsuite', async () => {
  accounts[TOKEN] = account([], [])
  addDeal()
  await comparison()
  const ranges = outside.map(({ url }) => ({
    start: url.searchParams.get('start'),
    end: url.searchParams.get('end'),
  }))
  const { this_month, last_month } = comparisonPeriods()
  assert.deepEqual(
    ranges.toSorted((a, b) => a.start.localeCompare(b.start)),
    [last_month, this_month],
  )
})

test('growth, a drop and no change, with two deals of a client in one row', async () => {
  accounts[TOKEN] = account(
    [igsRow('Acme', 10, 0.1), igsRow('Globex', 5, 0.2)],
    [igsRow('Acme', 4, 0.3), igsRow('Globex', 3, 0)],
  )
  accounts[OTHER_TOKEN] = account([igsRow('Initech', 2, 50)], [igsRow('Initech', 6, 50)])
  addDeal()
  addDeal({ brand: 'Globex' })
  addDeal({ brand: 'Initech', client: shroud, api_token: OTHER_TOKEN })
  const data = await comparison()
  assert.deepEqual(data.ftd, [row(ninja, null, 15, 7, 8), row(shroud, null, 2, 6, -4)])
  assert.deepEqual(data.deposits, [
    row(shroud, 'USD', 50, 50, 0),
    row(ninja, 'USD', 0.3, 0.3, 0),
  ])
})

test('deposits are split by currency while FTD stays one row', async () => {
  accounts[TOKEN] = account(
    [igsRow('Acme', 1, 100), igsRow('Euro', 2, 300)],
    [igsRow('Acme', 1, 150), igsRow('Euro', 1, 200)],
  )
  addDeal()
  addDeal({ brand: 'Euro', currency: 'EUR' })
  const data = await comparison()
  assert.deepEqual(data.ftd, [row(ninja, null, 3, 2, 1)])
  assert.deepEqual(data.deposits, [
    row(ninja, 'EUR', 300, 200, 100),
    row(ninja, 'USD', 100, 150, -50),
  ])
})

test('a call that fails in one period leaves the deal out of both', async () => {
  accounts[TOKEN] = account([igsRow('Acme', 10, 100)], [igsRow('Acme', 8, 80)])
  accounts[OTHER_TOKEN] = account(429, [igsRow('Globex', 5, 50)])
  addDeal()
  addDeal({ brand: 'Globex', api_token: OTHER_TOKEN })
  addDeal({ brand: 'Globex', client: shroud, api_token: 'wrong-token' })
  const data = await comparison()
  const busy = [{ brand: 'Globex', reason: 'iGsuite is busy. Try again in a minute.' }]
  const rejected = [{ brand: 'Globex', reason: 'iGsuite rejected the API token.' }]
  assert.deepEqual(data.ftd, [
    row(ninja, null, 10, 8, 2, busy),
    row(shroud, null, null, null, null, rejected),
  ])
  assert.deepEqual(data.deposits, [
    row(ninja, 'USD', 100, 80, 20, busy),
    row(shroud, 'USD', null, null, null, rejected),
  ])
})

test('a brand missing in one period but listed by name in the other counts as 0', async () => {
  // Two deals on each account, so a single unmatched row is not taken for the deal.
  accounts[TOKEN] = account(
    [igsRow('Acme', 3, 30), igsRow('Globex', 1, 10)],
    [igsRow('Acme', 4, 40)],
  )
  accounts[OTHER_TOKEN] = account(
    [igsRow('Initech', 2, 20)],
    [igsRow('Initech', 1, 10), igsRow('Umbrella', 7, 70)],
  )
  addDeal()
  addDeal({ brand: 'Globex' })
  addDeal({ brand: 'Initech', client: shroud, api_token: OTHER_TOKEN })
  addDeal({ brand: 'Umbrella', client: shroud, api_token: OTHER_TOKEN })
  const data = await comparison()
  assert.deepEqual(data.ftd, [row(ninja, null, 4, 4, 0), row(shroud, null, 2, 8, -6)])
})

test('a brand missing in both periods is left out', async () => {
  const rows = [igsRow('Globex', 1, 10), igsRow('Initech', 1, 10)]
  accounts[TOKEN] = account(rows, rows)
  addDeal()
  const [item] = (await comparison()).ftd
  assert.deepEqual(
    item,
    row(ninja, null, null, null, null, [
      {
        brand: 'Acme',
        reason: 'No iGsuite brand is called "Acme". This account has: Globex, Initech.',
      },
    ]),
  )
})

test('a counted deal is added once, and another client is told where it is counted', async () => {
  accounts[TOKEN] = account([igsRow('Acme', 5, 50)], [igsRow('Acme', 2, 20)])
  addDeal()
  addDeal()
  assert.deepEqual((await comparison()).ftd, [row(ninja, null, 5, 2, 3)])

  addDeal({ client: shroud })
  const data = await comparison()
  assert.deepEqual(data.ftd, [
    row(ninja, null, 5, 2, 3),
    row(shroud, null, null, null, null, [
      { brand: 'Acme', reason: 'Counted in the row of Tyler (ninja).' },
    ]),
  ])
})

test('a missing figure leaves the deal out of that list only', async () => {
  accounts[TOKEN] = account([igsRow('Acme', 5, null)], [igsRow('Acme', 2, 20)])
  addDeal()
  const data = await comparison()
  assert.deepEqual(data.ftd, [row(ninja, null, 5, 2, 3)])
  assert.deepEqual(data.deposits, [
    row(ninja, 'USD', null, null, null, [{ brand: 'Acme', reason: 'iGsuite sent no figure.' }]),
  ])
})

test('a deal that is not connected is counted and gives no row', async () => {
  addDeal({ api_token: '' })
  addDeal({ api_token: '', client: shroud })
  const data = await comparison()
  assert.equal(data.not_connected, 2)
  assert.deepEqual([data.ftd, data.deposits], [[], []])
})

test('rows are ordered by this month, last month, streamer and currency', async t => {
  const others = ['Zed', 'Amy', 'Bob'].map(streamer =>
    createClient(validateClient({ ...CLIENT, username: streamer, streamer }).value),
  )
  const [zed, amy, bob] = others
  t.after(() => {
    getDb().prepare('DELETE FROM deals').run()
    const remove = getDb().prepare('DELETE FROM clients WHERE id = ?')
    others.forEach(client => remove.run(client.id))
  })
  const add = (client, token, thisMonth, lastMonth, deal) => {
    const brand = deal?.brand ?? 'Acme'
    accounts[token] = account(
      thisMonth === null ? 500 : [igsRow(brand, thisMonth, thisMonth)],
      [igsRow(brand, lastMonth, lastMonth)],
    )
    addDeal({ ...deal, client, api_token: token })
  }
  add(shroud, 'a', null, 1)
  add(zed, 'b', 5, 1)
  add(amy, 'c', 5, 1)
  add(bob, 'd', 5, 2)
  add(ninja, 'e', 9, 0)
  add(amy, 'f', 5, 1, { brand: 'Euro', currency: 'EUR' })
  const data = await comparison()
  assert.deepEqual(
    data.ftd.map(item => item.streamer),
    ['Amy', 'Tyler', 'Bob', 'Zed', 'Mike'],
  )
  assert.deepEqual(
    data.deposits.map(item => [item.streamer, item.currency]),
    [
      ['Tyler', 'USD'],
      ['Bob', 'USD'],
      ['Amy', 'EUR'],
      ['Amy', 'USD'],
      ['Zed', 'USD'],
      ['Mike', 'USD'],
    ],
  )
})

test('the response never contains a token or a Base URL', async () => {
  accounts[TOKEN] = account([igsRow('Acme', 1, 1), igsRow('Initech', 1, 1)], 500)
  addDeal()
  addDeal({ api_token: 'wrong-token' })
  addDeal({ api_token: '' })
  const { text } = await get()
  for (const secret of [TOKEN, 'wrong-token', 'igs.example.com', 'api_token', 'base_url']) {
    assert.ok(!text.includes(secret), secret)
  }
})
