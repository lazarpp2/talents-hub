import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-dashboard-'))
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
const { saveBank } = await import('../services/paymentDetails.service.js')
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
  currency: 'EUR',
  company_name: 'Acme Ltd',
  company_address: '1 Main Street, Valletta',
  tax_id: 'MT12345678',
}

const BANK = {
  company: 'Tyler Ltd',
  iban: 'GB82WEST12345698765432',
  address: '3 High Street, London',
  tax_id: 'GB999',
}

const TALENTS_BANK = {
  company: 'Talents Ltd',
  iban: 'DE89370400440532013000',
  address: '4 Low Street, Berlin',
  tax_id: null,
}

const LAST_MONTH = "datetime('now', 'start of month', '-1 second')"
const THIS_MONTH = "datetime('now', 'start of month')"

let server
let origin
let adminCookie
let managerCookie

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
  adminCookie = sessionFor('admin@example.com', 'admin')
  managerCookie = sessionFor('manager@example.com', 'manager')
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
})

beforeEach(() => {
  const tables = [
    'accumulated_revenue',
    'our_invoices',
    'invoices',
    'month_closures',
    'deals',
    'brands',
    'clients',
  ]
  for (const table of tables) {
    getDb().prepare(`DELETE FROM ${table}`).run()
  }
  saveBank(TALENTS_BANK)
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

async function call(method, url, { body, cookie = adminCookie } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (cookie) headers.cookie = cookie
  const res = await fetch(`${origin}/api${url}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
  })
  return { status: res.status, headers: res.headers, body: await res.json() }
}

const newClient = (name = 'ninja') =>
  createClient(validateClient({ ...CLIENT, username: name, streamer: name }).value)

const newBrand = (overrides = {}) => createBrand(validateBrand({ ...BRAND, ...overrides }).value)

const newDeal = (client, brand, overrides = {}) =>
  createDeal(
    validateDeal({
      client_id: client.id,
      brand_id: brand.id,
      payment_recipient: 'streamer',
      revenue_recipient: 'client',
      payment_method_id: createPaymentMethod(client.id, 'bank', BANK).id,
      fix_fee: 1000,
      ...overrides,
    }).value,
  )

const closeMonth = (deal, { profit, correction, revenue_recipient = 'client' }) =>
  Number(
    getDb()
      .prepare(
        `INSERT INTO month_closures (
           deal_id, month, streamer, brand, currency, profit, correction, revenue_recipient
         ) VALUES (?, '2026-03', 'Tyler', 'Acme', 'EUR', ?, ?, ?)`,
      )
      .run(deal.id, profit, correction, revenue_recipient).lastInsertRowid,
  )

async function fixFeeInvoice(deal, amount) {
  const res = await call('POST', '/invoices/fix-fees', {
    body: { deal_id: deal.id, receiver: 'talents', payment_type: 'bank', amount },
  })
  assert.equal(res.status, 201, res.body.error)
}

const setCreatedAt = (table, id, expression) =>
  getDb().prepare(`UPDATE ${table} SET created_at = ${expression} WHERE id = ?`).run(id)

async function highlights(options) {
  const res = await call('GET', '/dashboard', options)
  assert.equal(res.status, 200, res.body.error)
  assert.equal(res.body.error, null)
  return res.body.data
}

test('without a cookie the dashboard returns 401, and a manager gets 200', async () => {
  const res = await call('GET', '/dashboard', { cookie: null })
  assert.equal(res.status, 401)
  assert.equal(res.body.data, null)
  await highlights({ cookie: managerCookie })
})

test('an empty database gives zero counts and no revenue', async () => {
  assert.deepEqual(await highlights(), {
    clients: { active: 0, new: 0 },
    brands: { active: 0, new: 0 },
    available_revenue: { clients: [], talents: [] },
  })
})

test('stopped and fraud clients are not active, and new starts with the month', async () => {
  for (const status of ['stopped', 'fraud']) {
    const { id } = newClient(status)
    getDb().prepare('UPDATE clients SET status = ? WHERE id = ?').run(status, id)
  }
  setCreatedAt('clients', newClient('old').id, LAST_MONTH)
  setCreatedAt('clients', newClient('boundary').id, THIS_MONTH)

  assert.deepEqual((await highlights()).clients, { active: 2, new: 3 })
})

test('a brand is active once when it has deals, and new starts with the month', async () => {
  const client = newClient()
  const withDeals = newBrand()
  newDeal(client, withDeals)
  newDeal(client, withDeals)
  setCreatedAt('brands', withDeals.id, LAST_MONTH)
  setCreatedAt('brands', newBrand({ brand: 'Beta' }).id, THIS_MONTH)

  assert.deepEqual((await highlights()).brands, { active: 1, new: 1 })
})

test('available revenue is totalled per currency and counts an accumulated row once', async () => {
  const client = newClient()
  const acme = newBrand()
  const beta = newBrand({ brand: 'Beta', currency: 'USD' })
  const first = newDeal(client, acme, { fix_fee: 1000 })
  const second = newDeal(client, beta, { fix_fee: 250.5 })
  const third = newDeal(client, acme, { fix_fee: null })
  const closureId = closeMonth(first, { profit: 500, correction: -100 })
  closeMonth(third, { profit: 200, correction: 50 })
  await fixFeeInvoice(first, 300)
  await fixFeeInvoice(second, 100.5)

  const expected = {
    clients: [
      { currency: 'EUR', amount: 1650 },
      { currency: 'USD', amount: 250.5 },
    ],
    talents: [
      { currency: 'EUR', amount: 95 },
      { currency: 'USD', amount: 10.05 },
    ],
  }
  assert.deepEqual((await highlights()).available_revenue, expected)

  const moved = await call('POST', '/our-invoices/accumulate', {
    body: { source: 'month_closure', source_id: closureId },
  })
  assert.equal(moved.status, 201, moved.body.error)
  assert.deepEqual((await highlights()).available_revenue, expected)

  const invoiced = await call('POST', '/our-invoices/accumulated', {
    body: { brand_id: acme.id, currency: 'EUR', amount: 40, payment_type: 'bank' },
  })
  assert.equal(invoiced.status, 201, invoiced.body.error)
  assert.deepEqual((await highlights()).available_revenue, expected)
})

test('a month whose revenue Talents takes adds its full amount to talents only', async () => {
  const deal = newDeal(newClient(), newBrand(), { fix_fee: null })
  closeMonth(deal, { profit: 500, correction: -50.5, revenue_recipient: 'talents' })

  assert.deepEqual((await highlights()).available_revenue, {
    clients: [],
    talents: [{ currency: 'EUR', amount: 449.5 }],
  })
})

test('revenue of a brand without a currency is listed last', async () => {
  const client = newClient()
  const old = newBrand({ brand: 'Old' })
  getDb().prepare('UPDATE brands SET currency = NULL WHERE id = ?').run(old.id)
  newDeal(client, old, { fix_fee: 10 })
  newDeal(client, newBrand(), { fix_fee: 20 })

  assert.deepEqual((await highlights()).available_revenue.clients, [
    { currency: 'EUR', amount: 20 },
    { currency: null, amount: 10 },
  ])
})
