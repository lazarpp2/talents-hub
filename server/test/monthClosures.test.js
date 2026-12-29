import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-month-closures-'))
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
const { closableMonths } = await import('../services/monthClosures.service.js')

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
// Taken from the service, so the tests do not expire.
const [MONTH, EARLIER_MONTH] = closableMonths()

const igsRow = (brandName, ttlCost = 250) => ({ brandName, ttlCost })

const realFetch = globalThis.fetch

let server
let origin
let client
const brandIds = new Map()
const cookies = {}

// The fake iGsuite: each token is answered with a status, rows, or a function of the start date
// that gives either. Every outside request is recorded.
let accounts
let outside

async function fakeFetch(input, init) {
  const url = new URL(input)
  if (url.origin === origin) return realFetch(input, init)
  const token = init.headers.Authorization.replace('Bearer ', '')
  outside.push({ url, token })
  let answer = accounts[token] ?? 401
  if (typeof answer === 'function') answer = answer(url.searchParams.get('start'))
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
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
  globalThis.fetch = fakeFetch
})

beforeEach(() => {
  getDb().prepare('DELETE FROM invoices').run()
  getDb().prepare('DELETE FROM month_closures').run()
  getDb().prepare('DELETE FROM deals').run()
  accounts = { [TOKEN]: [igsRow('Acme')], [OTHER_TOKEN]: [igsRow('Globex', 100)] }
  outside = []
})

after(() => {
  globalThis.fetch = realFetch
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

function brandId(brand, currency = 'USD') {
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

const dealBody = ({
  brand = 'Acme',
  currency,
  base_url = BASE_URL,
  api_token = TOKEN,
  client_id = client.id,
  cpa,
  revenue_recipient = 'client',
} = {}) => ({
  client_id,
  brand_id: brandId(brand, currency),
  payment_recipient: 'talents',
  revenue_recipient,
  base_url,
  api_token,
  cpa,
})

const addDeal = options => createDeal(validateDeal(dealBody(options)).value).id

// A second deal with its own account, so its figures are its own.
const addGlobexDeal = () => addDeal({ brand: 'Globex', api_token: OTHER_TOKEN })

async function call(method, url, body, role = 'admin') {
  const res = await fetch(`${origin}${url}`, {
    method,
    headers: {
      ...(role && { cookie: cookies[role] }),
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  })
  const text = await res.text()
  return { status: res.status, headers: res.headers, text, body: JSON.parse(text) }
}

async function get(url) {
  const res = await call('GET', url)
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)
  return res.body.data
}

const getMonth = (month = MONTH) => get(`/api/month-closures/months/${month}`)
const getClosures = () => get('/api/month-closures')

const close = (rows, month = MONTH) => call('POST', '/api/month-closures', { month, rows })

async function assertClosed(rows, month = MONTH) {
  const res = await close(rows, month)
  assert.equal(res.status, 201, res.text)
  assert.deepEqual(res.body, { data: { month, closed: rows.length }, error: null })
}

async function assertRefused(rows, error) {
  const res = await close(rows)
  assert.equal(res.status, 409, res.text)
  assert.deepEqual(res.body, { data: null, error })
}

const storedCount = () => getDb().prepare('SELECT COUNT(*) AS count FROM month_closures').get().count

test('closableMonths is the 12 completed months before today, newest first', () => {
  assert.deepEqual(closableMonths(new Date('2026-12-27T00:00:00Z')), [
    '2026-11',
    '2026-10',
    '2026-09',
    '2026-08',
    '2026-07',
    '2026-06',
    '2026-05',
    '2026-04',
    '2026-03',
    '2026-02',
    '2026-01',
    '2025-12',
  ])
  assert.equal(closableMonths(new Date('2026-01-01T00:00:00Z'))[0], '2025-12')
})

test('every route needs a session, and a manager may use them', async () => {
  const id = addDeal()
  const requests = [
    ['GET', '/api/month-closures'],
    ['GET', '/api/month-closures/months'],
    ['GET', `/api/month-closures/months/${MONTH}`],
    ['POST', '/api/month-closures', { month: MONTH, rows: [{ deal_id: id, profit: 250 }] }],
  ]
  for (const [method, url, body] of requests) {
    const res = await call(method, url, body, null)
    assert.equal(res.status, 401, `${method} ${url}`)
    assert.equal(res.body.data, null)
  }
  assert.equal(outside.length, 0)
  assert.equal(storedCount(), 0)

  for (const [method, url, body] of requests) {
    const res = await call(method, url, body, 'manager')
    assert.equal(res.status, method === 'POST' ? 201 : 200, `${method} ${url}`)
  }
  assert.deepEqual(await get('/api/month-closures/months'), closableMonths())
})

test('a month outside the list is refused without asking iGsuite', async () => {
  addDeal()
  const oldest = new Date(`${closableMonths().at(-1)}-01T00:00:00Z`)
  oldest.setUTCMonth(oldest.getUTCMonth() - 1)
  for (const month of [new Date().toISOString().slice(0, 7), oldest.toISOString().slice(0, 7), 'abc']) {
    const res = await call('GET', `/api/month-closures/months/${month}`)
    assert.equal(res.status, 400, month)
    assert.deepEqual(res.body, { data: null, error: 'Choose a month' })
  }
  assert.equal(outside.length, 0)
})

test("iGsuite is asked for the month's first and last day", async () => {
  addDeal()
  for (const month of closableMonths()) {
    outside = []
    await getMonth(month)
    const [{ url }] = outside
    assert.equal(url.searchParams.get('start'), `${month}-01`)
    const end = url.searchParams.get('end')
    assert.equal(end.slice(0, 7), month)
    // The day after the end is the first of another month.
    const next = new Date(`${end}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 1)
    assert.equal(next.getUTCDate(), 1, end)
  }
})

test("rows have the brand's currency and a rounded profit, and never the token", async () => {
  accounts[TOKEN] = [igsRow('Acme', 250.456)]
  accounts[OTHER_TOKEN] = [igsRow('Europa', 20.004)]
  const acme = addDeal()
  const europa = addDeal({ brand: 'Europa', currency: 'EUR', api_token: OTHER_TOKEN })
  const res = await call('GET', `/api/month-closures/months/${MONTH}`)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  const names = { username: CLIENT.username, streamer: CLIENT.streamer }
  assert.deepEqual(res.body.data, {
    month: MONTH,
    open: true,
    rows: [
      { deal_id: europa, ...names, brand: 'Europa', currency: 'EUR', profit: 20 },
      { deal_id: acme, ...names, brand: 'Acme', currency: 'USD', profit: 250.46 },
    ],
    ignored: [],
    unavailable: [],
    closed_count: 0,
  })
  await assertClosed([{ deal_id: acme, profit: 250.46 }])
  const list = await call('GET', '/api/month-closures')
  for (const text of [res.text, list.text]) {
    for (const secret of [TOKEN, OTHER_TOKEN, 'api_token', 'igs.example.com']) {
      assert.ok(!text.includes(secret), secret)
    }
  }
})

test('a month is open only when a profit is at least 10', async () => {
  addDeal()
  addGlobexDeal()
  for (const [first, second, open] of [
    [0, 0, false],
    [9.99, -50, false],
    [0, 10, true],
    [-50, 10, true],
  ]) {
    accounts[TOKEN] = [igsRow('Acme', first)]
    accounts[OTHER_TOKEN] = [igsRow('Globex', second)]
    assert.equal((await getMonth()).open, open, `${first}, ${second}`)
  }
})

test('a deal with a profit under 10 is ignored', async () => {
  const add = (brand, profit) => {
    accounts[brand] = [igsRow(brand, profit)]
    return addDeal({ brand, api_token: brand })
  }
  const under = add('Under', 9.99)
  const zero = add('Zero', 0)
  const negative = add('Negative', -50)
  const exact = add('Exact', 10)
  const rounded = add('Rounded', 9.996)
  const data = await getMonth()
  const names = { username: CLIENT.username, streamer: CLIENT.streamer }
  assert.deepEqual(data.ignored, [
    { deal_id: negative, ...names, brand: 'Negative' },
    { deal_id: zero, ...names, brand: 'Zero' },
    { deal_id: under, ...names, brand: 'Under' },
  ])
  assert.deepEqual(
    data.rows.map(row => [row.deal_id, row.profit]),
    [
      [rounded, 10],
      [exact, 10],
    ],
  )
  assert.deepEqual(data.unavailable, [])
})

test("a small deal that repeats another deal's figures is ignored too", async () => {
  accounts[TOKEN] = [igsRow('Acme', 5)]
  const first = addDeal()
  const second = addDeal()
  const data = await getMonth()
  assert.deepEqual(
    data.ignored.map(row => row.deal_id),
    [second, first],
  )
  assert.deepEqual(data.rows, [])
  assert.deepEqual(data.unavailable, [])
})

test('an ignored deal cannot be closed', async () => {
  const acme = addDeal()
  const globex = addGlobexDeal()
  accounts[OTHER_TOKEN] = [igsRow('Globex', 9)]
  const error = `The profit of ${CLIENT.streamer} · Globex is under 10, so it cannot be closed.`
  await assertRefused([{ deal_id: globex, profit: 9 }], error)
  // The browser's profit does not count.
  await assertRefused([{ deal_id: globex, profit: 12 }], error)
  await assertRefused(
    [
      { deal_id: acme, profit: 250 },
      { deal_id: globex, profit: 9 },
    ],
    error,
  )
  assert.equal(storedCount(), 0)
})

test('a correction does not affect the minimum', async () => {
  const acme = addDeal()
  const globex = addGlobexDeal()
  accounts[OTHER_TOKEN] = [igsRow('Globex', 5)]
  await assertRefused(
    [{ deal_id: globex, profit: 5, correction: 100 }],
    `The profit of ${CLIENT.streamer} · Globex is under 10, so it cannot be closed.`,
  )
  assert.equal(storedCount(), 0)
  await assertClosed([{ deal_id: acme, profit: 250, correction: -245 }])
  assert.equal(storedCount(), 1)
})

test('deals that cannot be closed are listed as unavailable, with the reason', async () => {
  const good = addDeal()
  const counted = addDeal()
  const notConnected = addDeal({ api_token: '' })
  const rejected = addDeal({ api_token: 'wrong-token' })
  const data = await getMonth()
  assert.deepEqual(
    data.rows.map(row => row.deal_id),
    [good],
  )
  assert.deepEqual(
    data.unavailable.map(({ deal_id, status, reason }) => ({ deal_id, status, reason })),
    [
      { deal_id: rejected, status: 'error', reason: 'iGsuite rejected the API token.' },
      {
        deal_id: notConnected,
        status: 'not_connected',
        reason: 'No API connection: this deal has no Base URL or API token.',
      },
      {
        deal_id: counted,
        status: 'counted',
        reason: `Counted in the row of ${CLIENT.streamer} (${CLIENT.username}).`,
      },
    ],
  )
  await assertRefused(
    [{ deal_id: counted, profit: 250 }],
    `${CLIENT.streamer} · Acme: Counted in the row of ${CLIENT.streamer} (${CLIENT.username}).`,
  )
  assert.equal(storedCount(), 0)
})

test('a closed deal leaves the month, which stays open until no profit is left', async () => {
  const acme = addDeal()
  const globex = addGlobexDeal()
  await assertClosed([{ deal_id: acme, profit: 250 }])
  let data = await getMonth()
  assert.equal(data.open, true)
  assert.equal(data.closed_count, 1)
  assert.deepEqual(
    data.rows.map(row => row.deal_id),
    [globex],
  )

  await assertClosed([{ deal_id: globex, profit: 100 }])
  data = await getMonth()
  assert.equal(data.open, false)
  assert.equal(data.closed_count, 2)
  assert.deepEqual(data.rows, [])

  // Another month is unaffected.
  const earlier = await getMonth(EARLIER_MONTH)
  assert.equal(earlier.closed_count, 0)
  assert.equal(earlier.rows.length, 2)
})

test('corrections are stored, and the amount is the profit with its correction', async () => {
  const ids = [addDeal(), addGlobexDeal(), addDeal({ brand: 'Initech', api_token: 'third' })]
  accounts.third = [igsRow('Initech', 40)]
  await assertClosed([
    { deal_id: ids[0], profit: 250, correction: 25.5 },
    { deal_id: ids[1], profit: 100, correction: -10.25 },
    { deal_id: ids[2], profit: 40 },
  ])
  assert.deepEqual(
    getDb().prepare('SELECT correction FROM month_closures ORDER BY id').pluck().all(),
    [25.5, -10.25, 0],
  )
  const { months, for_invoice } = await getClosures()
  assert.deepEqual(months, [
    { month: MONTH, currency: 'USD', profit: 390, corrections: 15.25, remaining: 405.25 },
  ])
  assert.deepEqual(
    for_invoice.map(row => [row.deal_id, row.amount]),
    [
      [ids[2], 40],
      [ids[1], 89.75],
      [ids[0], 275.5],
    ],
  )
})

test('a month that Talents takes the revenue of is totalled but is not for invoice', async () => {
  const talents = addDeal({ revenue_recipient: 'talents' })
  const clients = addGlobexDeal()
  await assertClosed([
    { deal_id: talents, profit: 250 },
    { deal_id: clients, profit: 100 },
  ])
  const stored = () =>
    getDb().prepare('SELECT deal_id, revenue_recipient FROM month_closures ORDER BY id').all()
  const expected = [
    { deal_id: talents, revenue_recipient: 'talents' },
    { deal_id: clients, revenue_recipient: 'client' },
  ]
  assert.deepEqual(stored(), expected)
  const before = await getClosures()
  assert.deepEqual(
    before.for_invoice.map(row => row.deal_id),
    [clients],
  )
  assert.deepEqual(before.months, [
    { month: MONTH, currency: 'USD', profit: 350, corrections: 0, remaining: 350 },
  ])

  // Editing the deal leaves its closed month as it was.
  const edited = await call('PUT', `/api/deals/${talents}`, dealBody({ revenue_recipient: 'client' }))
  assert.equal(edited.status, 200, edited.text)
  assert.equal(edited.body.data.revenue_recipient, 'client')
  assert.deepEqual(stored(), expected)
  assert.deepEqual(await getClosures(), before)
})

test('a correction larger than the profit gives a negative amount that is still listed', async () => {
  const id = addDeal()
  await assertClosed([{ deal_id: id, profit: 250, correction: -300 }])
  const { months, for_invoice } = await getClosures()
  assert.equal(months[0].remaining, -50)
  assert.equal(for_invoice[0].amount, -50)
})

test('totals are added up in cents, one item per month and currency', async () => {
  accounts[TOKEN] = start => [igsRow('Acme', start.startsWith(MONTH) ? 10.1 : 70)]
  accounts[OTHER_TOKEN] = [igsRow('Globex', 10.2)]
  accounts.third = [igsRow('Europa', 30)]
  const acme = addDeal()
  const globex = addGlobexDeal()
  const europa = addDeal({ brand: 'Europa', currency: 'EUR', api_token: 'third' })
  await assertClosed([{ deal_id: acme, profit: 70 }], EARLIER_MONTH)
  await assertClosed([
    { deal_id: acme, profit: 10.1 },
    { deal_id: globex, profit: 10.2 },
    { deal_id: europa, profit: 30 },
  ])
  assert.deepEqual((await getClosures()).months, [
    { month: MONTH, currency: 'EUR', profit: 30, corrections: 0, remaining: 30 },
    { month: MONTH, currency: 'USD', profit: 20.3, corrections: 0, remaining: 20.3 },
    { month: EARLIER_MONTH, currency: 'USD', profit: 70, corrections: 0, remaining: 70 },
  ])
})

test('an invalid request is rejected before iGsuite is asked', async () => {
  const id = addDeal()
  const row = { deal_id: id, profit: 250 }
  const current = new Date().toISOString().slice(0, 7)
  const deals = 'Choose valid deals'
  const correction = 'Correction must be a number with up to 2 decimals'
  for (const [body, error] of [
    [{}, 'Choose a month'],
    [{ month: current, rows: [row] }, 'Choose a month'],
    [{ month: MONTH }, 'Choose at least one streamer'],
    [{ month: MONTH, rows: [] }, 'Choose at least one streamer'],
    [{ month: MONTH, rows: 'all' }, 'Choose at least one streamer'],
    [{ month: MONTH, rows: [null] }, deals],
    [{ month: MONTH, rows: [{ ...row, deal_id: String(id) }] }, deals],
    [{ month: MONTH, rows: [{ ...row, deal_id: 1.5 }] }, deals],
    [{ month: MONTH, rows: [row, row] }, deals],
    [{ month: MONTH, rows: [{ deal_id: id }] }, deals],
    [{ month: MONTH, rows: [{ ...row, profit: '250' }] }, deals],
    [{ month: MONTH, rows: [{ ...row, correction: '5' }] }, correction],
    [{ month: MONTH, rows: [{ ...row, correction: 1.005 }] }, correction],
    [{ month: MONTH, rows: [{ ...row, correction: -2000000000 }] }, correction],
  ]) {
    const res = await call('POST', '/api/month-closures', body)
    assert.equal(res.status, 400, JSON.stringify(body))
    assert.deepEqual(res.body, { data: null, error }, JSON.stringify(body))
  }
  assert.equal(outside.length, 0)
  assert.equal(storedCount(), 0)
})

test('a deal closed twice, a changed profit and a missing currency are refused', async () => {
  const acme = addDeal()
  await assertClosed([{ deal_id: acme, profit: 250 }])
  await assertRefused(
    [{ deal_id: acme, profit: 250 }],
    `${CLIENT.streamer} · Acme is already closed for this month.`,
  )

  const globex = addGlobexDeal()
  await assertRefused(
    [{ deal_id: globex, profit: 99.99 }],
    `The profit of ${CLIENT.streamer} · Globex has changed. Check the months again.`,
  )

  accounts.third = [igsRow('Nocash', 50)]
  const nocash = addDeal({ brand: 'Nocash', api_token: 'third' })
  getDb().prepare('UPDATE brands SET currency = NULL WHERE id = ?').run(brandId('Nocash'))
  await assertRefused([{ deal_id: nocash, profit: 50 }], 'Add a currency to Nocash first.')

  await assertRefused([{ deal_id: 999999, profit: 1 }], 'Deal not found')
  assert.equal(storedCount(), 1)
})

test('when one of two deals is refused, nothing is stored', async () => {
  const acme = addDeal()
  const globex = addGlobexDeal()
  await assertRefused(
    [
      { deal_id: acme, profit: 250 },
      { deal_id: globex, profit: 1 },
    ],
    `The profit of ${CLIENT.streamer} · Globex has changed. Check the months again.`,
  )
  assert.equal(storedCount(), 0)
})

test('renaming the client and brand does not change a closure', async () => {
  const names = { username: 'before', streamer: 'Before' }
  const renamed = createClient(validateClient({ ...CLIENT, ...names }).value)
  const id = addDeal({ brand: 'Oldname', client_id: renamed.id, api_token: 'third' })
  accounts.third = [igsRow('Oldname', 12)]
  await assertClosed([{ deal_id: id, profit: 12 }])
  const before = await getClosures()

  const clientRes = await call('PUT', `/api/clients/${renamed.id}`, {
    ...CLIENT,
    username: 'after',
    streamer: 'After',
  })
  assert.equal(clientRes.status, 200, clientRes.text)
  const brandRes = await call('PUT', `/api/brands/${brandId('Oldname')}`, {
    brand: 'Newname',
    base_url: 'https://brand.example.com/',
    main_geos: ['US'],
    payment_type: 'bank',
    currency: 'EUR',
  })
  assert.equal(brandRes.status, 200, brandRes.text)

  assert.deepEqual(await getClosures(), before)
  const [row] = before.for_invoice
  assert.deepEqual([row.streamer, row.brand, row.currency], ['Before', 'Oldname', 'USD'])
})

test('a deal with a closure cannot be deleted or moved, but can still be edited', async () => {
  const id = addDeal()
  await assertClosed([{ deal_id: id, profit: 250 }])

  const deleted = await call('DELETE', `/api/deals/${id}`)
  assert.equal(deleted.status, 409)
  assert.deepEqual(deleted.body, {
    data: null,
    error: 'This deal has closed months and cannot be deleted.',
  })

  const other = createClient(
    validateClient({ ...CLIENT, username: 'shroud', streamer: 'Mike' }).value,
  )
  for (const change of [{ brand: 'Globex' }, { client_id: other.id }]) {
    const moved = await call('PUT', `/api/deals/${id}`, dealBody(change))
    assert.equal(moved.status, 409)
    assert.deepEqual(moved.body, {
      data: null,
      error: 'This deal has closed months, so its client and brand cannot be changed.',
    })
  }

  const edited = await call('PUT', `/api/deals/${id}`, dealBody({ cpa: 50 }))
  assert.equal(edited.status, 200, edited.text)
  assert.equal(edited.body.data.cpa, 50)
})

test('for_invoice rows carry the deal data and the balance left to invoice', async () => {
  const acme = addDeal()
  const globex = addGlobexDeal()
  await assertClosed([
    { deal_id: acme, profit: 250, correction: 0.3 },
    { deal_id: globex, profit: 100, correction: -150 },
  ])
  const [negative, positive] = (await getClosures()).for_invoice
  const { id, created_at, ...fields } = positive
  assert.ok(created_at)
  assert.deepEqual(fields, {
    deal_id: acme,
    client_id: client.id,
    streamer: CLIENT.streamer,
    brand: 'Acme',
    month: MONTH,
    amount: 250.3,
    invoiced: 0,
    balance: 250.3,
    currency: 'USD',
    payment_recipient: 'talents',
    payment_method_id: null,
    missing_brand_fields: ['Company Name', 'Company Address', 'Tax ID'],
  })
  assert.deepEqual([negative.amount, negative.invoiced, negative.balance], [-50, 0, -50])

  getDb()
    .prepare(
      `INSERT INTO invoices (source, deal_id, month_closure_id, month, streamer, receiver,
         payment_type, payment_details, amount, currency)
       VALUES ('month_closure', ?, ?, ?, 'Tyler', 'talents', 'bank', '{}', 0.1, 'USD')`,
    )
    .run(acme, id, MONTH)
  const row = (await getClosures()).for_invoice[1]
  assert.deepEqual([row.amount, row.invoiced, row.balance], [250.3, 0.1, 250.2])
})
