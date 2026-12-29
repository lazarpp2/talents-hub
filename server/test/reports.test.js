import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-reports-'))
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
const PERIOD = 'start=2026-01-01&end=2026-01-31'

const FIGURES = {
  clicks: 100,
  nrc: 20,
  ftd: 10,
  ftdDeposits: 500.5,
  deposits: 900,
  withdrawals: 100,
  totalNgr: 700,
  ttlCost: 250,
}
const METRICS = {
  clicks: 100,
  nrc: 20,
  ftd: 10,
  ftd_deposits: 500.5,
  deposits: 900,
  withdrawals: 100,
  ngr: 700,
  profit: 250,
}
const ZEROS = Object.fromEntries(Object.keys(METRICS).map(metric => [metric, 0]))

const igsRow = (brandName, overrides) => ({ brandName, ...FIGURES, ...overrides })

const realFetch = globalThis.fetch

let server
let origin
let client
let otherClient
const brandIds = new Map()
const cookies = {}

// The fake iGsuite: what each token is answered with, and every outside request made.
let accounts
let outside

async function fakeFetch(input, init) {
  const url = new URL(input)
  if (url.origin === origin) return realFetch(input, init)
  const token = init.headers.Authorization.replace('Bearer ', '')
  outside.push({ url, token })
  const answer = accounts[token] ?? 401
  if (typeof answer === 'number') return new Response('{}', { status: answer })
  return Response.json({ data: answer, meta: { lastPage: 1 } })
}

before(async () => {
  for (const role of ['admin', 'manager']) {
    const { lastInsertRowid } = getDb()
      .prepare('INSERT INTO users (email, role) VALUES (?, ?)')
      .run(`${role}@example.com`, role)
    const token = jwt.sign({ userId: lastInsertRowid, purpose: 'session' }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
    })
    cookies[role] = `token=${token}`
  }
  client = createClient(validateClient(CLIENT).value)
  otherClient = createClient(
    validateClient({ ...CLIENT, username: 'shroud', streamer: 'Mike' }).value,
  )
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
  globalThis.fetch = fakeFetch
})

beforeEach(() => {
  getDb().prepare('DELETE FROM deals').run()
  accounts = { [TOKEN]: [igsRow('Acme')] }
  outside = []
})

after(() => {
  globalThis.fetch = realFetch
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

function brandId(brand) {
  if (!brandIds.has(brand)) {
    const value = validateBrand({
      brand,
      base_url: 'https://brand.example.com/',
      main_geos: ['US'],
      payment_type: 'bank',
      currency: 'USD',
    }).value
    brandIds.set(brand, createBrand(value).id)
  }
  return brandIds.get(brand)
}

function addDeal({
  brand = 'Acme',
  base_url = BASE_URL,
  api_token = TOKEN,
  client_id = client.id,
} = {}) {
  const { value } = validateDeal({
    client_id,
    brand_id: brandId(brand),
    payment_recipient: 'talents',
    revenue_recipient: 'client',
    base_url,
    api_token,
  })
  return createDeal(value).id
}

async function report(query = PERIOD, role = 'admin') {
  const res = await fetch(`${origin}/api/reports?${query}`, {
    headers: role ? { cookie: cookies[role] } : {},
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, text, body: JSON.parse(text) }
}

async function reportData() {
  const res = await report()
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)
  return res.body.data
}

const byDealId = data => new Map(data.rows.map(row => [row.deal_id, row]))

// The rows of a successful report, by deal id.
const rows = async () => byDealId(await reportData())

function assertOk(row, metrics) {
  assert.deepEqual(
    { status: row.status, error: row.error, metrics: row.metrics },
    { status: 'ok', error: null, metrics },
  )
}

function assertFailed(row, error) {
  assert.deepEqual(
    { status: row.status, error: row.error, metrics: row.metrics },
    { status: 'error', error, metrics: null },
  )
}

test('a request without a session is refused, and a manager may use it', async () => {
  addDeal()
  const refused = await report(PERIOD, null)
  assert.equal(refused.status, 401)
  assert.equal(refused.body.data, null)
  assert.equal(outside.length, 0)

  const res = await report(PERIOD, 'manager')
  assert.equal(res.status, 200)
  assert.equal(res.body.data.rows.length, 1)
})

test('a missing or invalid date and a start after the end are rejected', async () => {
  addDeal()
  const invalid = 'Choose a start and end date'
  for (const [query, error] of [
    ['', invalid],
    ['start=2026-01-01', invalid],
    ['end=2026-01-31', invalid],
    ['start=2026-02-30&end=2026-03-31', invalid],
    ['start=2026-01-01&end=2026-02-29', invalid],
    ['start=2026-13-01&end=2026-12-31', invalid],
    ['start=2026-1-1&end=2026-01-31', invalid],
    ['start=2026-01-01&start=2026-01-02&end=2026-01-31', invalid],
    ['start=2026-02-01&end=2026-01-31', 'The start date must not be after the end date'],
  ]) {
    const res = await report(query)
    assert.equal(res.status, 400, query)
    assert.deepEqual(res.body, { data: null, error }, query)
  }
  assert.equal(outside.length, 0)
  assert.equal((await report('start=2028-02-29&end=2028-02-29')).status, 200)
})

test('an ok row has every field and metric, and the dates are passed on', async () => {
  const id = addDeal()
  const res = await report()
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.deepEqual(res.body, {
    data: {
      start: '2026-01-01',
      end: '2026-01-31',
      rows: [
        {
          deal_id: id,
          client_id: client.id,
          brand_id: brandId('Acme'),
          username: CLIENT.username,
          streamer: CLIENT.streamer,
          brand: 'Acme',
          status: 'ok',
          error: null,
          metrics: METRICS,
          casinos: [{ name: 'Acme', metrics: METRICS }],
          counted_in: null,
        },
      ],
      unassigned: [],
    },
    error: null,
  })
  const [{ url }] = outside
  assert.equal(url.origin, 'https://igs.example.com')
  assert.equal(url.searchParams.get('start'), '2026-01-01')
  assert.equal(url.searchParams.get('end'), '2026-01-31')
})

test('a deal without a Base URL or token is not connected and nothing is requested', async () => {
  const ids = [addDeal({ base_url: '' }), addDeal({ api_token: '' })]
  const byId = await rows()
  assert.deepEqual([...byId.keys()], [...ids].reverse())
  for (const row of byId.values()) {
    assert.deepEqual(
      { status: row.status, error: row.error, metrics: row.metrics },
      { status: 'not_connected', error: null, metrics: null },
    )
  }
  assert.equal(outside.length, 0)
})

test('a failing deal does not fail the others, and an iGsuite 401 is a row error', async () => {
  const good = addDeal()
  const bad = addDeal({ api_token: 'wrong-token' })
  const byId = await rows()
  assertOk(byId.get(good), METRICS)
  assertFailed(byId.get(bad), 'iGsuite rejected the API token.')
})

test('an unexpected error gives a fixed message and logs only its name', async t => {
  const good = addDeal()
  const bad = addDeal()
  // validateDeal never stores such a link, so it is written directly.
  getDb().prepare('UPDATE deals SET base_url = ? WHERE id = ?').run('not a link', bad)
  const log = t.mock.method(console, 'error', () => {})
  const byId = await rows()
  assertOk(byId.get(good), METRICS)
  assertFailed(byId.get(bad), 'Could not load the figures.')
  assert.deepEqual(
    log.mock.calls.map(call => call.arguments),
    [[`Report failed for deal ${bad}: TypeError`]],
  )
})

test('rule 1: no rows from iGsuite gives zeros', async () => {
  accounts[TOKEN] = []
  const id = addDeal()
  assertOk((await rows()).get(id), ZEROS)
})

test('rule 2: rows of the deal brand are added up, ignoring case and spaces', async () => {
  accounts[TOKEN] = [
    igsRow('  aCME ', { clicks: null, nrc: null }),
    igsRow('ACME', { clicks: null, nrc: 5 }),
    igsRow('Globex', { clicks: 9999 }),
  ]
  const id = addDeal()
  assertOk((await rows()).get(id), {
    clicks: null,
    nrc: 5,
    ftd: 20,
    ftd_deposits: 1001,
    deposits: 1800,
    withdrawals: 200,
    ngr: 1400,
    profit: 500,
  })
})

test('rule 3: the only row of an account used by one deal is taken', async () => {
  accounts[TOKEN] = [igsRow('Acme Casino')]
  const id = addDeal()
  assertOk((await rows()).get(id), METRICS)
})

test('rule 4: several unmatched rows are an error naming the brands once each', async () => {
  accounts[TOKEN] = [igsRow('Globex'), igsRow('Initech'), igsRow('Globex')]
  const id = addDeal()
  assertFailed(
    (await rows()).get(id),
    'No iGsuite brand is called "Acme". This account has: Globex, Initech.',
  )
})

test('rule 4: one unmatched row on an account shared by two deals is an error', async () => {
  accounts[TOKEN] = [igsRow('Globex')]
  const matched = addDeal({ brand: 'Globex' })
  const unmatched = addDeal()
  const byId = await rows()
  assertOk(byId.get(matched), METRICS)
  assertFailed(byId.get(unmatched), 'No iGsuite brand is called "Acme". This account has: Globex.')
})

const GLOBEX = { ...METRICS, clicks: 9 }
const INITECH = { ...METRICS, clicks: 7 }

test('casinos: a deal alone on its account lists every brand, and metrics stay its own', async () => {
  accounts[TOKEN] = [igsRow('Acme'), igsRow('Globex', { clicks: 9 })]
  const id = addDeal()
  const row = (await rows()).get(id)
  assertOk(row, METRICS)
  assert.deepEqual(row.casinos, [
    { name: 'Acme', metrics: METRICS },
    { name: 'Globex', metrics: GLOBEX },
  ])
})

test('casinos: a row whose brand matches none of several is an error and still lists them', async () => {
  accounts[TOKEN] = [igsRow('Globex', { clicks: 9 }), igsRow('Initech', { clicks: 7 })]
  const id = addDeal()
  const row = (await rows()).get(id)
  assertFailed(row, 'No iGsuite brand is called "Acme". This account has: Globex, Initech.')
  assert.deepEqual(row.casinos, [
    { name: 'Globex', metrics: GLOBEX },
    { name: 'Initech', metrics: INITECH },
  ])
})

test('casinos: each deal on a shared account lists only its own brand', async () => {
  accounts[TOKEN] = [igsRow('Acme'), igsRow('Globex', { clicks: 9 }), igsRow('Initech')]
  const acme = addDeal()
  const globex = addDeal({ brand: 'Globex' })
  const data = await reportData()
  const byId = byDealId(data)
  assert.deepEqual(byId.get(acme).casinos, [{ name: 'Acme', metrics: METRICS }])
  assert.deepEqual(byId.get(globex).casinos, [{ name: 'Globex', metrics: GLOBEX }])
  assert.equal(byId.get(acme).counted_in, null)
  assert.equal(byId.get(globex).counted_in, null)
  assert.deepEqual(
    data.unassigned.map(item => item.casino),
    ['Initech'],
  )
})

const ownClient = { client_id: 0, username: CLIENT.username, streamer: CLIENT.streamer }

test('casinos: unmatched casinos on a shared account are listed once in unassigned', async () => {
  accounts[TOKEN] = [
    igsRow('Acme'),
    igsRow(' Initech ', { clicks: 3 }),
    igsRow(null),
    igsRow('INITECH', { clicks: 4 }),
  ]
  const oldest = addDeal()
  addDeal({ brand: 'Globex' })
  const { unassigned } = await reportData()
  const clients = [{ ...ownClient, client_id: client.id }]
  assert.deepEqual(unassigned, [
    {
      key: `${oldest}-0`,
      clients,
      casino: 'Initech',
      metrics: {
        clicks: 7,
        nrc: 40,
        ftd: 20,
        ftd_deposits: 1001,
        deposits: 1800,
        withdrawals: 200,
        ngr: 1400,
        profit: 500,
      },
    },
    { key: `${oldest}-1`, clients, casino: null, metrics: METRICS },
  ])
})

test('casinos: two deals with one brand list it once, on the older deal', async () => {
  accounts[TOKEN] = [igsRow('Acme')]
  const older = addDeal()
  const newer = addDeal({ client_id: otherClient.id })
  const data = await reportData()
  const byId = byDealId(data)
  assert.deepEqual(byId.get(older).casinos, [{ name: 'Acme', metrics: METRICS }])
  assert.equal(byId.get(older).counted_in, null)
  assertOk(byId.get(newer), METRICS)
  assert.deepEqual(byId.get(newer).casinos, [])
  assert.deepEqual(byId.get(newer).counted_in, {
    deal_id: older,
    username: CLIENT.username,
    streamer: CLIENT.streamer,
  })
  assert.deepEqual(data.unassigned, [])
})

test('casinos: unassigned names each client of the account once', async () => {
  accounts[TOKEN] = [igsRow('Initech')]
  addDeal()
  addDeal({ brand: 'Globex' })
  addDeal({ client_id: otherClient.id })
  const [item] = (await reportData()).unassigned
  assert.deepEqual(
    item.clients.toSorted((a, b) => a.client_id - b.client_id),
    [
      { ...ownClient, client_id: client.id },
      { client_id: otherClient.id, username: 'shroud', streamer: 'Mike' },
    ],
  )
})

test('casinos: a token saved with and without "Bearer " is one account', async () => {
  accounts[TOKEN] = [igsRow('Acme'), igsRow('Initech')]
  const older = addDeal({ api_token: `Bearer ${TOKEN}` })
  const newer = addDeal()
  const data = await reportData()
  assert.equal(outside.length, 1)
  assert.equal(byDealId(data).get(newer).counted_in.deal_id, older)
  assert.deepEqual(
    data.unassigned.map(item => item.casino),
    ['Initech'],
  )
})

test('casinos: unassigned is empty for an unshared account and a failed call', async () => {
  accounts[TOKEN] = [igsRow('Acme'), igsRow('Initech')]
  addDeal()
  const failed = [addDeal({ api_token: 'wrong-token' }), addDeal({ api_token: 'wrong-token' })]
  const data = await reportData()
  assert.deepEqual(data.unassigned, [])
  const byId = byDealId(data)
  for (const id of failed) {
    assert.equal(byId.get(id).casinos, null)
    assert.equal(byId.get(id).counted_in, null)
  }
})

test('casinos: null for a deal with no brand of its own on a shared account', async () => {
  accounts[TOKEN] = [igsRow('Globex')]
  addDeal({ brand: 'Globex' })
  const unmatched = addDeal()
  assert.equal((await rows()).get(unmatched).casinos, null)
})

test('casinos: brands are grouped ignoring case and spaces, and a missing name is null', async () => {
  accounts[TOKEN] = [igsRow('  aCME '), igsRow('ACME'), igsRow(null)]
  const id = addDeal()
  assert.deepEqual((await rows()).get(id).casinos, [
    {
      name: 'aCME',
      metrics: {
        clicks: 200,
        nrc: 40,
        ftd: 20,
        ftd_deposits: 1001,
        deposits: 1800,
        withdrawals: 200,
        ngr: 1400,
        profit: 500,
      },
    },
    { name: null, metrics: METRICS },
  ])
})

test('casinos: empty without iGsuite rows, null when nothing was read', async () => {
  accounts[TOKEN] = []
  const empty = addDeal()
  const notConnected = addDeal({ api_token: '' })
  const rejected = addDeal({ api_token: 'wrong-token' })
  const byId = await rows()
  assert.deepEqual(byId.get(empty).casinos, [])
  assert.equal(byId.get(notConnected).casinos, null)
  assert.equal(byId.get(rejected).casinos, null)
})

test('deals on the same account share one request, and nothing is kept for the next', async () => {
  addDeal()
  addDeal({ base_url: 'https://igs.example.com/other' })
  await rows()
  assert.equal(outside.length, 1)
  await rows()
  assert.equal(outside.length, 2)
})

test('the response never contains a token or a Base URL', async () => {
  addDeal()
  addDeal({ api_token: 'wrong-token' })
  addDeal({ brand: 'Umbrella' })
  addDeal({ api_token: '' })
  accounts[TOKEN] = [igsRow('Acme'), igsRow('Initech')]
  const { text, body } = await report()
  assert.equal(body.data.unassigned.length, 1)
  for (const secret of [TOKEN, 'wrong-token', 'igs.example.com', 'api_token', 'base_url']) {
    assert.ok(!text.includes(secret), secret)
  }
})
