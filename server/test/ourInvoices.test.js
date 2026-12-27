import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-our-invoices-'))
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
const { saveBank, saveCrypto } = await import('../services/paymentDetails.service.js')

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
  client = createClient(validateClient(CLIENT).value)
  brand = createBrand(validateBrand(BRAND).value)
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
})

beforeEach(() => {
  for (const table of ['our_invoices', 'invoices', 'month_closures', 'deals']) {
    getDb().prepare(`DELETE FROM ${table}`).run()
  }
  updateBrand(brand.id, validateBrand(BRAND).value)
  saveCrypto(TALENTS_CRYPTO)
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

const newDeal = (overrides = {}) =>
  createDeal(
    validateDeal({
      client_id: client.id,
      brand_id: brand.id,
      payment_recipient: 'talents',
      fix_fee: 1000,
      ...overrides,
    }).value,
  )

async function fixFeeInvoice(deal, amount) {
  const res = await call('POST', '/invoices/fix-fees', {
    body: { deal_id: deal.id, receiver: 'talents', payment_type: 'bank', amount },
  })
  assert.equal(res.status, 201, res.body.error)
  return res.body.data
}

const closeMonth = (deal, { month = '2026-03', profit = 500, correction = 0 } = {}) =>
  Number(
    getDb()
      .prepare(
        `INSERT INTO month_closures (deal_id, month, streamer, brand, currency, profit, correction)
         VALUES (?, ?, 'Tyler', 'Acme', 'EUR', ?, ?)`,
      )
      .run(deal.id, month, profit, correction).lastInsertRowid,
  )

const setCreatedAt = (invoice, createdAt) =>
  getDb().prepare('UPDATE invoices SET created_at = ? WHERE id = ?').run(createdAt, invoice.id)

const revenue = async () => (await call('GET', '/our-invoices/revenue')).body.data

const generate = (source, source_id, extra = {}, options) =>
  call('POST', '/our-invoices', {
    body: { source, source_id, payment_type: 'bank', ...extra },
    ...options,
  })

const allRows = () => getDb().prepare('SELECT * FROM our_invoices ORDER BY id').all()

async function assertRejected(body, status, error) {
  const before = allRows()
  const res = await call('POST', '/our-invoices', { body })
  assert.equal(res.status, status, JSON.stringify(body))
  assert.deepEqual(res.body, { data: null, error })
  assert.deepEqual(allRows(), before)
}

test('every route without a cookie returns 401 and stores nothing', async () => {
  const invoice = await fixFeeInvoice(newDeal(), 100)
  for (const res of [
    await call('GET', '/our-invoices/revenue', { cookie: null }),
    await generate('fix_fee', invoice.id, {}, { cookie: null }),
    await call('GET', '/our-invoices/1', { cookie: null }),
  ]) {
    assert.equal(res.status, 401)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual(allRows(), [])
})

test('a manager can list the revenue and generate an invoice', async () => {
  const invoice = await fixFeeInvoice(newDeal(), 100)
  const list = await call('GET', '/our-invoices/revenue', { cookie: managerCookie })
  assert.equal(list.status, 200)
  assert.equal(list.body.data.length, 1)
  const res = await generate('fix_fee', invoice.id, {}, { cookie: managerCookie })
  assert.equal(res.status, 201)
})

test('a fix fee invoiced in two parts gives two rows, and one not invoiced gives none', async () => {
  const deal = newDeal()
  const first = await fixFeeInvoice(deal, 300)
  const second = await fixFeeInvoice(deal, 700)
  newDeal()
  const rows = await revenue()
  assert.deepEqual(
    rows.map(row => [row.source, row.source_id, row.amount]).sort((a, b) => a[1] - b[1]),
    [['fix_fee', first.id, 30], ['fix_fee', second.id, 70]],
  )
})

test('a closed month gives 10% of profit plus correction, and its AFF invoice gives no row', async () => {
  const invoiced = closeMonth(newDeal(), { profit: 500, correction: -100 })
  const plain = closeMonth(newDeal(), { profit: 200, correction: 50 })
  const aff = await call('POST', '/invoices/month-closures', {
    body: { month_closure_id: invoiced, receiver: 'talents', payment_type: 'bank', amount: 150 },
  })
  assert.equal(aff.status, 201, aff.body.error)
  const rows = await revenue()
  assert.deepEqual(
    rows.map(row => [row.source, row.source_id, row.amount]).sort((a, b) => a[1] - b[1]),
    [['month_closure', invoiced, 40], ['month_closure', plain, 25]],
  )
})

test('10% is rounded to the cent', async () => {
  const small = closeMonth(newDeal(), { profit: 0.15 })
  const large = closeMonth(newDeal(), { profit: 1234.56 })
  const amounts = new Map((await revenue()).map(row => [row.source_id, row.amount]))
  assert.equal(amounts.get(small), 0.02)
  assert.equal(amounts.get(large), 123.46)
})

test('the month of a fix fee row is the UTC month the invoice was created in', async () => {
  const invoice = await fixFeeInvoice(newDeal(), 100)
  setCreatedAt(invoice, '2026-01-31 23:59:59')
  const [row] = await revenue()
  assert.equal(row.month, '2026-01')
})

test('rows are sorted by month, newest first, across both sources', async () => {
  const deal = newDeal()
  setCreatedAt(await fixFeeInvoice(deal, 100), '2026-02-10 10:00:00')
  setCreatedAt(await fixFeeInvoice(deal, 100), '2026-04-10 10:00:00')
  closeMonth(deal, { month: '2026-01' })
  closeMonth(deal, { month: '2026-03' })
  closeMonth(deal, { month: '2025-12' })
  assert.deepEqual(
    (await revenue()).map(row => row.month),
    ['2026-04', '2026-03', '2026-02', '2026-01', '2025-12'],
  )
})

test('each source can be invoiced, and its row then names the invoice', async () => {
  const deal = newDeal()
  const invoice = await fixFeeInvoice(deal, 100)
  const closure = closeMonth(deal)
  for (const [source, source_id] of [['fix_fee', invoice.id], ['month_closure', closure]]) {
    const res = await generate(source, source_id)
    assert.equal(res.status, 201, res.body.error)
    const { data } = res.body
    assert.match(data.number, /^TH-\d{5}$/)
    assert.equal(data.number, `TH-${String(data.id).padStart(5, '0')}`)
    assert.equal(data.source, source)
    assert.equal('payment_details' in data, false)
    const row = (await revenue()).find(item => item.source === source)
    assert.deepEqual(row.our_invoice, { id: data.id, number: data.number })
  }
})

test('an amount in the body is ignored', async () => {
  const invoice = await fixFeeInvoice(newDeal(), 100)
  const res = await generate('fix_fee', invoice.id, { amount: 9999 })
  assert.equal(res.status, 201)
  assert.equal(res.body.data.amount, 10)
  assert.equal(allRows()[0].amount, 10)
})

test('a second invoice for the same row returns 409 and stores nothing', async () => {
  const deal = newDeal()
  const invoice = await fixFeeInvoice(deal, 100)
  const closure = closeMonth(deal)
  for (const [source, source_id] of [['fix_fee', invoice.id], ['month_closure', closure]]) {
    assert.equal((await generate(source, source_id)).status, 201)
    await assertRejected(
      { source, source_id, payment_type: 'crypto' },
      409,
      'An invoice has already been generated for this row.',
    )
  }
})

test('a body that does not name a revenue row is rejected', async () => {
  const invoice = await fixFeeInvoice(newDeal(), 100)
  const good = { source: 'fix_fee', source_id: invoice.id, payment_type: 'bank' }
  for (const body of [
    undefined,
    { ...good, source: 'streamer_fee' },
    { ...good, source: 'toString' },
    { ...good, source: ['fix_fee'] },
    { ...good, source_id: String(invoice.id) },
    { ...good, source_id: 1.5 },
    { ...good, source_id: undefined },
  ]) {
    await assertRejected(body, 400, 'Choose a revenue row')
  }
  await assertRejected({ ...good, source_id: 999999 }, 404, 'Revenue row not found')
  await assertRejected({ ...good, source: 'month_closure' }, 404, 'Revenue row not found')
  await assertRejected({ ...good, payment_type: 'cash' }, 400, 'Choose Crypto or Bank')
  await assertRejected({ ...good, payment_type: undefined }, 400, 'Choose Crypto or Bank')
})

test('a row with nothing to invoice is listed but rejected', async () => {
  const closures = [
    closeMonth(newDeal(), { profit: 100, correction: -100 }),
    closeMonth(newDeal(), { profit: 100, correction: -150 }),
    closeMonth(newDeal(), { profit: 0.04 }),
  ]
  assert.equal((await revenue()).length, 3)
  for (const source_id of closures) {
    await assertRejected(
      { source: 'month_closure', source_id, payment_type: 'bank' },
      400,
      'This row has no amount to invoice',
    )
  }
})

test('a brand with missing fields or unfilled Talents details is rejected', async () => {
  const source_id = closeMonth(newDeal())
  const body = { source: 'month_closure', source_id, payment_type: 'bank' }

  updateBrand(brand.id, validateBrand({ ...BRAND, company_name: '', tax_id: '' }).value)
  await assertRejected(body, 400, 'Add these to the brand first: Company Name, Tax ID')
  updateBrand(brand.id, validateBrand(BRAND).value)

  saveBank({ ...TALENTS_BANK, iban: null })
  await assertRejected(body, 400, 'The Talents payment details are not filled in')
})

test('an issued invoice keeps its values when the brand and the Talents details change', async () => {
  const source_id = closeMonth(newDeal())
  const { data } = (await generate('month_closure', source_id)).body
  updateBrand(
    brand.id,
    validateBrand({
      ...BRAND,
      company_name: 'New Ltd',
      company_address: '2 New Street',
      tax_id: 'NEW1',
    }).value,
  )
  saveBank({ ...TALENTS_BANK, company: 'Other Ltd' })

  const res = await call('GET', `/our-invoices/${data.id}`)
  assert.equal(res.status, 200)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(res.body.data.company_name, BRAND.company_name)
  assert.equal(res.body.data.company_address, BRAND.company_address)
  assert.equal(res.body.data.tax_id, BRAND.tax_id)
  assert.deepEqual(res.body.data.payment_details, TALENTS_BANK)
})

test('GET on an unknown or non-numeric id returns 404', async () => {
  for (const id of ['999999', 'abc', '1.5']) {
    const res = await call('GET', `/our-invoices/${id}`)
    assert.equal(res.status, 404, id)
    assert.deepEqual(res.body, { data: null, error: 'Invoice not found' })
  }
})

test('an AFF invoice used by Our Invoices cannot be deleted, and others still can', async () => {
  const deal = newDeal()
  const used = await fixFeeInvoice(deal, 100)
  const free = await fixFeeInvoice(deal, 100)
  assert.equal((await generate('fix_fee', used.id)).status, 201)

  const refused = await call('DELETE', `/invoices/${used.id}`)
  assert.equal(refused.status, 409)
  assert.deepEqual(refused.body, {
    data: null,
    error: 'This invoice is part of Our Invoices and cannot be deleted.',
  })
  assert.equal((await call('GET', `/invoices/${used.id}`)).status, 200)
  assert.equal((await call('DELETE', `/invoices/${free.id}`)).status, 200)
})
