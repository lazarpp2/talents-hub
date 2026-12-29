import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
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
let bankMethod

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
  bankMethod = createPaymentMethod(client.id, 'bank', BANK)
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  origin = `http://127.0.0.1:${server.address().port}`
})

beforeEach(() => {
  for (const table of ['accumulated_revenue', 'our_invoices', 'invoices', 'month_closures', 'deals']) {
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
      payment_recipient: 'streamer',
      revenue_recipient: 'client',
      payment_method_id: bankMethod.id,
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

const closeMonth = (
  deal,
  { month = '2026-03', profit = 500, correction = 0, revenue_recipient = 'client' } = {},
) =>
  Number(
    getDb()
      .prepare(
        `INSERT INTO month_closures (
           deal_id, month, streamer, brand, currency, profit, correction, revenue_recipient
         ) VALUES (?, ?, 'Tyler', 'Acme', 'EUR', ?, ?, ?)`,
      )
      .run(deal.id, month, profit, correction, revenue_recipient).lastInsertRowid,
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

test('a month whose revenue Talents takes is a row for its full amount', async () => {
  const figures = { profit: 500, correction: -50.5 }
  const full = closeMonth(newDeal(), { ...figures, revenue_recipient: 'talents' })
  const share = closeMonth(newDeal(), figures)
  const rows = await revenue()
  assert.deepEqual(
    rows.map(row => [row.source, row.source_id, row.amount]).sort((a, b) => a[1] - b[1]),
    [['month_closure', full, 449.5], ['month_closure', share, 44.95]],
  )

  for (const [source_id, amount, recipient] of [[full, 449.5, 'talents'], [share, 44.95, 'client']]) {
    const res = await generate('month_closure', source_id)
    assert.equal(res.status, 201, res.body.error)
    assert.equal(res.body.data.amount, amount)
    assert.equal('revenue_recipient' in res.body.data, false)
    const detail = (await call('GET', `/our-invoices/${res.body.data.id}`)).body.data
    assert.equal(detail.amount, amount)
    assert.equal(detail.revenue_recipient, recipient)
  }
  for (const item of (await call('GET', '/our-invoices')).body.data) {
    assert.equal('revenue_recipient' in item, false)
  }
})

test('a fix fee invoice and a client payment request have no revenue_recipient', async () => {
  const invoice = await fixFeeInvoice(newDeal(), 100)
  for (const res of [await generate('fix_fee', invoice.id), await requestPayment()]) {
    assert.equal(res.status, 201, res.body.error)
    const detail = (await call('GET', `/our-invoices/${res.body.data.id}`)).body.data
    assert.equal(detail.revenue_recipient, null)
  }
})

test('a month whose revenue Talents takes, with 0 or less, is listed but rejected', async () => {
  const closures = [
    closeMonth(newDeal(), { profit: 100, correction: -100, revenue_recipient: 'talents' }),
    closeMonth(newDeal(), { profit: 100, correction: -150, revenue_recipient: 'talents' }),
    closeMonth(newDeal(), { profit: -0, correction: -0, revenue_recipient: 'talents' }),
  ]
  const amounts = new Map((await revenue()).map(row => [row.source_id, row.amount]))
  assert.deepEqual(closures.map(id => amounts.get(id)), [0, -50, 0])
  for (const source_id of closures) {
    await assertRejected(
      { source: 'month_closure', source_id, payment_type: 'bank' },
      400,
      'This row has no amount to invoice',
    )
    await assertNotAccumulated(
      'month_closure',
      source_id,
      400,
      'This row has no amount to invoice',
    )
  }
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

test('a new invoice has status generated in the response, the list and GET /:id', async () => {
  const res = await generate('month_closure', closeMonth(newDeal()))
  assert.equal(res.status, 201, res.body.error)
  assert.equal(res.body.data.status, 'generated')
  assert.equal((await call('GET', '/our-invoices')).body.data[0].status, 'generated')
  assert.equal((await call('GET', `/our-invoices/${res.body.data.id}`)).body.data.status, 'generated')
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

const accumulate = (source, source_id, options) =>
  call('POST', '/our-invoices/accumulate', { body: { source, source_id }, ...options })

const accumulated = async () => (await call('GET', '/our-invoices/accumulated')).body.data

const allAccumulated = () =>
  getDb().prepare('SELECT * FROM accumulated_revenue ORDER BY id').all()

async function assertNotAccumulated(source, source_id, status, error) {
  const before = allAccumulated()
  const res = await accumulate(source, source_id)
  assert.equal(res.status, status, `${source} ${source_id}`)
  assert.deepEqual(res.body, { data: null, error })
  assert.deepEqual(allAccumulated(), before)
}

async function accumulateClosure(overrides, deal = newDeal()) {
  const id = closeMonth(deal, overrides)
  const res = await accumulate('month_closure', id)
  assert.equal(res.status, 201, res.body.error)
  return id
}

test('accumulating without a cookie returns 401, and a manager may accumulate and list', async () => {
  const closure = closeMonth(newDeal())
  for (const res of [
    await call('GET', '/our-invoices/accumulated', { cookie: null }),
    await accumulate('month_closure', closure, { cookie: null }),
  ]) {
    assert.equal(res.status, 401)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual(allAccumulated(), [])

  const res = await accumulate('month_closure', closure, { cookie: managerCookie })
  assert.equal(res.status, 201)
  assert.deepEqual(res.body, {
    data: { source: 'month_closure', source_id: closure },
    error: null,
  })
  const list = await call('GET', '/our-invoices/accumulated', { cookie: managerCookie })
  assert.equal(list.status, 200)
  assert.equal(list.body.data.length, 1)
})

test('accumulated rows of both sources leave the revenue and add up for the brand', async () => {
  const deal = newDeal()
  const invoice = await fixFeeInvoice(deal, 100)
  const closure = closeMonth(deal)
  assert.equal((await accumulate('fix_fee', invoice.id)).status, 201)
  assert.equal((await accumulate('month_closure', closure)).status, 201)
  assert.deepEqual(await revenue(), [])
  assert.deepEqual(await accumulated(), [
    {
      brand_id: brand.id,
      brand: 'Acme',
      currency: 'EUR',
      amount: 60,
      missing_brand_fields: [],
    },
  ])
})

test('accumulated amounts are added in cents', async () => {
  await accumulateClosure({ profit: 1 })
  await accumulateClosure({ profit: 2 })
  const [total] = await accumulated()
  assert.equal(total.amount, 0.3)
})

test('each currency and each brand has its own total, in name order', async () => {
  await accumulateClosure()
  const dollars = closeMonth(newDeal())
  getDb().prepare("UPDATE month_closures SET currency = 'USD' WHERE id = ?").run(dollars)
  assert.equal((await accumulate('month_closure', dollars)).status, 201)
  assert.deepEqual(
    (await accumulated()).map(item => [item.brand, item.currency, item.amount]),
    [['Acme', 'EUR', 50], ['Acme', 'USD', 50]],
  )

  const other = createBrand(validateBrand({ ...BRAND, brand: 'aardvark' }).value)
  await accumulateClosure({ profit: 100 }, newDeal({ brand_id: other.id }))
  assert.deepEqual(
    (await accumulated()).map(item => [item.brand_id, item.brand, item.currency]),
    [
      [other.id, 'aardvark', 'EUR'],
      [brand.id, 'Acme', 'EUR'],
      [brand.id, 'Acme', 'USD'],
    ],
  )
})

test('an accumulated row cannot be accumulated again or invoiced by itself', async () => {
  const deal = newDeal()
  const invoice = await fixFeeInvoice(deal, 100)
  const closure = closeMonth(deal)
  const message = 'This row is already in Accumulated Revenue.'
  for (const [source, source_id] of [['fix_fee', invoice.id], ['month_closure', closure]]) {
    assert.equal((await accumulate(source, source_id)).status, 201)
    await assertNotAccumulated(source, source_id, 409, message)
    await assertRejected({ source, source_id, payment_type: 'bank' }, 409, message)
  }
})

test('a row whose total is invoiced is listed again with that invoice', async () => {
  const source_id = await accumulateClosure()
  const other = closeMonth(newDeal())
  const { data } = (await generate('month_closure', other)).body
  getDb().prepare('UPDATE accumulated_revenue SET our_invoice_id = ?').run(data.id)

  const row = (await revenue()).find(item => item.source_id === source_id)
  assert.deepEqual(row.our_invoice, { id: data.id, number: data.number })
  assert.deepEqual(await accumulated(), [])
  const message = 'An invoice has already been generated for this row.'
  await assertNotAccumulated('month_closure', source_id, 409, message)
  await assertRejected({ source: 'month_closure', source_id, payment_type: 'bank' }, 409, message)
})

test('a row that cannot be invoiced cannot be accumulated', async () => {
  const invoiced = closeMonth(newDeal())
  assert.equal((await generate('month_closure', invoiced)).status, 201)
  await assertNotAccumulated(
    'month_closure',
    invoiced,
    409,
    'An invoice has already been generated for this row.',
  )
  for (const profit of [0, -100]) {
    const id = closeMonth(newDeal(), { profit })
    await assertNotAccumulated('month_closure', id, 400, 'This row has no amount to invoice')
  }
  await assertNotAccumulated('streamer_fee', invoiced, 400, 'Choose a revenue row')
  await assertNotAccumulated('month_closure', String(invoiced), 400, 'Choose a revenue row')
  await assertNotAccumulated('month_closure', 999999, 404, 'Revenue row not found')
})

test('a brand with missing fields can be accumulated and reports them', async () => {
  updateBrand(brand.id, validateBrand({ ...BRAND, company_name: '', tax_id: '' }).value)
  await accumulateClosure()
  const [total] = await accumulated()
  assert.deepEqual(total.missing_brand_fields, ['Company Name', 'Tax ID'])
})

test('an accumulated AFF invoice cannot be deleted', async () => {
  const invoice = await fixFeeInvoice(newDeal(), 100)
  assert.equal((await accumulate('fix_fee', invoice.id)).status, 201)
  const res = await call('DELETE', `/invoices/${invoice.id}`)
  assert.equal(res.status, 409)
  assert.deepEqual(res.body, {
    data: null,
    error: 'This invoice is part of Our Invoices and cannot be deleted.',
  })
})

const invoiceTotal = (overrides = {}, options) =>
  call('POST', '/our-invoices/accumulated', {
    body: { brand_id: brand.id, currency: 'EUR', amount: 50, payment_type: 'bank', ...overrides },
    ...options,
  })

async function assertTotalRejected(overrides, status, error) {
  const before = [allRows(), allAccumulated()]
  const res = await invoiceTotal(overrides)
  assert.equal(res.status, status, JSON.stringify(overrides))
  assert.deepEqual(res.body, { data: null, error })
  assert.deepEqual([allRows(), allAccumulated()], before)
}

const CHANGED = 'The accumulated amount has changed. Refresh the page.'
const NOTHING = 'Nothing is accumulated for this brand'

test('invoicing a total without a cookie returns 401, and a manager may generate one', async () => {
  await accumulateClosure()
  const refused = await invoiceTotal({}, { cookie: null })
  assert.equal(refused.status, 401)
  assert.equal(refused.body.data, null)
  assert.deepEqual(allRows(), [])
  assert.equal((await invoiceTotal({}, { cookie: managerCookie })).status, 201)
})

test('a total is invoiced as one invoice, and its rows return to the revenue with it', async () => {
  await accumulateClosure()
  await accumulateClosure({ profit: 200 })
  const res = await invoiceTotal({ amount: 70 })
  assert.equal(res.status, 201, res.body.error)
  const { data } = res.body
  assert.match(data.number, /^TH-\d{5}$/)
  assert.equal(data.source, 'accumulated')
  assert.equal(data.amount, 70)
  assert.equal(data.invoice_id, null)
  assert.equal(data.month_closure_id, null)
  assert.equal('payment_details' in data, false)
  assert.deepEqual(await accumulated(), [])
  assert.deepEqual(
    (await revenue()).map(row => row.our_invoice),
    [
      { id: data.id, number: data.number },
      { id: data.id, number: data.number },
    ],
  )
})

test('an accumulated invoice lists its items in order, and one for a single row has none', async () => {
  const deal = newDeal()
  const fixFee = await fixFeeInvoice(deal, 100)
  setCreatedAt(fixFee, '2026-02-10 10:00:00')
  await accumulateClosure({ month: '2026-04', profit: 0.1 * 10 })
  const early = await accumulateClosure({ month: '2026-01', profit: 2 })
  getDb()
    .prepare("UPDATE accumulated_revenue SET streamer = 'Shroud' WHERE month_closure_id = ?")
    .run(early)
  assert.equal((await accumulate('fix_fee', fixFee.id)).status, 201)

  const { data } = (await invoiceTotal({ amount: 10.3 })).body
  assert.equal(data.month, '2026-04')
  assert.equal(data.streamer, 'Shroud, Tyler')
  const detail = (await call('GET', `/our-invoices/${data.id}`)).body.data
  const item = (source, month, streamer, amount, revenue_recipient) =>
    ({ source, month, streamer, amount, revenue_recipient })
  assert.deepEqual(detail.items, [
    item('month_closure', '2026-01', 'Shroud', 0.2, 'client'),
    item('fix_fee', '2026-02', 'Tyler', 10, null),
    item('month_closure', '2026-04', 'Tyler', 0.1, 'client'),
  ])
  assert.equal(detail.revenue_recipient, null)
  const cents = detail.items.reduce((sum, item) => sum + Math.round(item.amount * 100), 0)
  assert.equal(cents, Math.round(detail.amount * 100))

  const single = (await generate('month_closure', closeMonth(newDeal()))).body.data
  const res = await call('GET', `/our-invoices/${single.id}`)
  assert.equal('items' in res.body.data, false)
})

test('a full amount and a 10% amount of one brand accumulate into one invoice', async () => {
  const figures = { profit: 500, correction: -50.5 }
  await accumulateClosure({ ...figures, month: '2026-01', revenue_recipient: 'talents' })
  await accumulateClosure({ ...figures, month: '2026-02' })
  assert.equal((await accumulated())[0].amount, 494.45)

  const res = await invoiceTotal({ amount: 494.45 })
  assert.equal(res.status, 201, res.body.error)
  assert.equal(res.body.data.amount, 494.45)
  const detail = (await call('GET', `/our-invoices/${res.body.data.id}`)).body.data
  assert.deepEqual(
    detail.items.map(item => [item.month, item.amount, item.revenue_recipient]),
    [['2026-01', 449.5, 'talents'], ['2026-02', 44.95, 'client']],
  )
})

test('rows of another currency or brand stay accumulated', async () => {
  await accumulateClosure()
  const dollars = closeMonth(newDeal())
  getDb().prepare("UPDATE month_closures SET currency = 'USD' WHERE id = ?").run(dollars)
  assert.equal((await accumulate('month_closure', dollars)).status, 201)
  const other = createBrand(validateBrand({ ...BRAND, brand: 'Zenith' }).value)
  await accumulateClosure({ profit: 100 }, newDeal({ brand_id: other.id }))

  const { data } = (await invoiceTotal()).body
  assert.equal(data.amount, 50)
  assert.deepEqual(
    (await accumulated()).map(item => [item.brand_id, item.currency, item.amount]),
    [[brand.id, 'USD', 50], [other.id, 'EUR', 10]],
  )
  assert.equal((await call('GET', `/our-invoices/${data.id}`)).body.data.items.length, 1)
})

test('a row accumulated after an invoice starts a new total', async () => {
  await accumulateClosure()
  const first = (await invoiceTotal()).body.data
  await accumulateClosure({ profit: 200 })
  assert.equal((await accumulated())[0].amount, 20)
  const res = await invoiceTotal({ amount: 20 })
  assert.equal(res.status, 201, res.body.error)
  assert.notEqual(res.body.data.id, first.id)
  for (const id of [first.id, res.body.data.id]) {
    assert.equal((await call('GET', `/our-invoices/${id}`)).body.data.items.length, 1)
  }
})

test('a stale amount, a repeated request and a bad brand or currency are rejected', async () => {
  await accumulateClosure()
  for (const amount of [49.99, 500, '50', null, undefined]) {
    await assertTotalRejected({ amount }, 409, CHANGED)
  }
  for (const overrides of [
    { brand_id: String(brand.id) },
    { brand_id: 1.5 },
    { brand_id: undefined },
    { currency: ['EUR'] },
    { currency: undefined },
  ]) {
    await assertTotalRejected(overrides, 400, 'Choose a brand')
  }
  await assertTotalRejected({ brand_id: 999999 }, 404, NOTHING)
  await assertTotalRejected({ currency: 'USD' }, 404, NOTHING)
  assert.equal((await invoiceTotal()).status, 201)
  await assertTotalRejected({}, 404, NOTHING)
})

test('a total passes the same brand, payment type and Talents checks as a row', async () => {
  await accumulateClosure()
  await assertTotalRejected({ payment_type: 'cash' }, 400, 'Choose Crypto or Bank')

  updateBrand(brand.id, validateBrand({ ...BRAND, company_name: '', tax_id: '' }).value)
  await assertTotalRejected({}, 400, 'Add these to the brand first: Company Name, Tax ID')
  updateBrand(brand.id, validateBrand(BRAND).value)

  saveBank({ ...TALENTS_BANK, iban: null })
  await assertTotalRejected({}, 400, 'The Talents payment details are not filled in')
})

test('an accumulated invoice keeps its values and items when the brand changes', async () => {
  await accumulateClosure()
  const { data } = (await invoiceTotal()).body
  const before = (await call('GET', `/our-invoices/${data.id}`)).body.data
  updateBrand(
    brand.id,
    validateBrand({ ...BRAND, brand: 'Renamed', company_name: 'New Ltd', tax_id: 'NEW1' }).value,
  )
  const after = (await call('GET', `/our-invoices/${data.id}`)).body.data
  assert.deepEqual(after, before)
  assert.equal(after.brand, 'Acme')
  assert.equal(after.company_name, BRAND.company_name)
  assert.equal(after.items.length, 1)
})

const requestPayment = (overrides = {}, options) =>
  call('POST', '/our-invoices/clients', {
    body: { client_id: client.id, payment_type: 'bank', amount: 250.5, ...overrides },
    ...options,
  })

const allOurInvoices = options => call('GET', '/our-invoices', options)

async function assertPaymentRejected(overrides, status, error) {
  const before = allRows()
  const res = await requestPayment(overrides)
  assert.equal(res.status, status, JSON.stringify(overrides))
  assert.deepEqual(res.body, { data: null, error })
  assert.deepEqual(allRows(), before)
}

test('listing and requesting a client payment need a cookie, and a manager may do both', async () => {
  for (const res of [
    await allOurInvoices({ cookie: null }),
    await requestPayment({}, { cookie: null }),
  ]) {
    assert.equal(res.status, 401)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual(allRows(), [])

  const created = await requestPayment({}, { cookie: managerCookie })
  assert.equal(created.status, 201, created.body.error)
  const list = await allOurInvoices({ cookie: managerCookie })
  assert.equal(list.status, 200)
  assert.deepEqual(list.body, { data: [created.body.data], error: null })
})

test('the currency of a client invoice follows the payment type', async () => {
  for (const [payment_type, currency, sent] of [['bank', 'EUR', 'USD'], ['crypto', 'USD', 'EUR']]) {
    const monthBefore = new Date().toISOString().slice(0, 7)
    const res = await requestPayment({ payment_type, currency: sent })
    const monthAfter = new Date().toISOString().slice(0, 7)
    assert.equal(res.status, 201, res.body.error)
    const { data } = res.body
    assert.equal(data.currency, currency)
    assert.equal(data.payment_type, payment_type)
    assert.equal(data.source, 'client_fee')
    assert.equal(data.brand, null)
    assert.equal(data.streamer, 'Tyler')
    assert.equal(data.amount, 250.5)
    assert.equal(data.invoice_id, null)
    assert.equal(data.month_closure_id, null)
    assert.ok([monthBefore, monthAfter].includes(data.month), data.month)
    assert.equal('payment_details' in data, false)
  }
})

test('a client invoice has no company fields or items, and shows the Talents details', async () => {
  const { data } = (await requestPayment()).body
  const res = await call('GET', `/our-invoices/${data.id}`)
  assert.equal(res.status, 200)
  assert.equal(res.body.data.company_name, null)
  assert.equal(res.body.data.company_address, null)
  assert.equal(res.body.data.tax_id, null)
  assert.deepEqual(res.body.data.payment_details, TALENTS_BANK)
  assert.equal('items' in res.body.data, false)
})

test('a bad client payment request is rejected and stores nothing', async () => {
  for (const client_id of [undefined, null, String(client.id), 1.5]) {
    await assertPaymentRejected({ client_id }, 400, 'Choose a client')
  }
  await assertPaymentRejected({ client_id: 999999 }, 404, 'Client not found')
  for (const payment_type of ['cash', undefined]) {
    await assertPaymentRejected({ payment_type }, 400, 'Choose Crypto or Bank')
  }
  for (const amount of [0, -1, 1.234, '100', undefined]) {
    await assertPaymentRejected({ amount }, 400, 'Amount must be more than 0, with up to 2 decimals')
  }
  saveBank({ ...TALENTS_BANK, iban: null })
  await assertPaymentRejected({}, 400, 'The Talents payment details are not filled in')
})

test('the list has brand and client invoices together, newest first', async () => {
  const first = (await generate('month_closure', closeMonth(newDeal()))).body.data
  const second = (await requestPayment()).body.data
  const third = (await generate('month_closure', closeMonth(newDeal()))).body.data
  const res = await allOurInvoices()
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.data, [third, second, first])
  for (const item of res.body.data) assert.equal('payment_details' in item, false)
})

test('a client invoice is not part of the revenue or the accumulated totals', async () => {
  assert.equal((await requestPayment()).status, 201)
  assert.deepEqual(await revenue(), [])
  assert.deepEqual(await accumulated(), [])
})

test('a client with a client invoice can be deleted, and the invoice stays', async () => {
  const other = createClient(
    validateClient({ ...CLIENT, username: 'shroud', streamer: 'Shroud' }).value,
  )
  const { data } = (await requestPayment({ client_id: other.id })).body
  assert.equal(allRows()[0].client_id, other.id)

  assert.equal((await call('DELETE', `/clients/${other.id}`)).status, 200)
  const [row, ...rest] = allRows()
  assert.equal(rest.length, 0)
  assert.equal(row.id, data.id)
  assert.equal(row.client_id, null)
  assert.equal(row.streamer, 'Shroud')
})

test("a talents deal's fix fee invoice is not a revenue row, and can be deleted", async () => {
  const invoice = await fixFeeInvoice(newDeal({ payment_recipient: 'talents' }), 100)
  assert.equal(invoice.section, 'our')
  assert.deepEqual(await revenue(), [])
  await assertRejected(
    { source: 'fix_fee', source_id: invoice.id, payment_type: 'bank' },
    404,
    'Revenue row not found',
  )
  await assertNotAccumulated('fix_fee', invoice.id, 404, 'Revenue row not found')
  assert.equal((await call('DELETE', `/invoices/${invoice.id}`)).status, 200)
})

test('an older invoice on a talents deal, with no section, is still a revenue row', async () => {
  const invoice = await fixFeeInvoice(newDeal({ payment_recipient: 'talents' }), 100)
  getDb().prepare('UPDATE invoices SET section = NULL WHERE id = ?').run(invoice.id)
  assert.deepEqual(
    (await revenue()).map(row => [row.source, row.source_id, row.amount]),
    [['fix_fee', invoice.id, 10]],
  )
})

// getDb() keeps the one database it opened, so the old table is opened in a process of its own.
test('an existing our_invoices table gains client_id and keeps its row', () => {
  const dbPath = path.join(tmpDir, 'old.db')
  const oldDb = new Database(dbPath)
  // The tables the old one references are created only by getDb().
  oldDb.pragma('foreign_keys = OFF')
  oldDb.exec(`
    CREATE TABLE our_invoices (
      id               INTEGER PRIMARY KEY AUTOINCREMENT,
      source           TEXT NOT NULL,
      invoice_id       INTEGER REFERENCES invoices(id),
      month_closure_id INTEGER REFERENCES month_closures(id),
      month            TEXT NOT NULL,
      streamer         TEXT NOT NULL,
      brand            TEXT NOT NULL,
      company_name     TEXT NOT NULL,
      company_address  TEXT NOT NULL,
      tax_id           TEXT NOT NULL,
      payment_type     TEXT NOT NULL,
      payment_details  TEXT NOT NULL,
      amount           REAL NOT NULL,
      currency         TEXT NOT NULL,
      created_at       TEXT DEFAULT (datetime('now'))
    );
    INSERT INTO our_invoices (
      source, month, streamer, brand, company_name, company_address, tax_id, payment_type,
      payment_details, amount, currency
    ) VALUES (
      'accumulated', '2026-01', 'Tyler', 'Acme', 'Acme Ltd', '1 Main Street', 'MT1', 'bank',
      '{}', 10, 'EUR'
    )
  `)
  const original = oldDb.prepare('SELECT * FROM our_invoices').get()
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
      migrated.prepare('SELECT * FROM our_invoices').all(),
      [{ ...original, client_id: null, status: 'generated' }],
      `open ${open}`,
    )
    migrated.close()
  }
})

const move = (id, from, to, options) =>
  call('PUT', `/our-invoices/${id}/status`, { body: { from, to }, ...options })

async function assertNotMoved(res, status, error) {
  assert.equal(res.status, status)
  assert.deepEqual(res.body, { data: null, error })
}

test('moving without a cookie returns 401, and a manager may move an invoice', async () => {
  const invoice = (await requestPayment()).body.data
  const res = await move(invoice.id, 'generated', 'sent', { cookie: null })
  assert.equal(res.status, 401)
  assert.equal(res.body.data, null)
  assert.equal(allRows()[0].status, 'generated')

  const moved = await move(invoice.id, 'generated', 'sent', { cookie: managerCookie })
  assert.equal(moved.status, 200)
  assert.equal(moved.body.data.status, 'sent')
})

test('an invoice moves to sent, to received and back one step at a time', async () => {
  const invoice = (await requestPayment()).body.data
  let from = 'generated'
  for (const to of ['sent', 'received', 'sent', 'generated']) {
    const res = await move(invoice.id, from, to)
    assert.equal(res.status, 200, res.body.error)
    assert.deepEqual(res.body, { data: { ...invoice, status: to }, error: null })
    assert.deepEqual((await call('GET', '/our-invoices')).body.data, [res.body.data])
    from = to
  }
})

test('a move that is not allowed returns 400', async () => {
  const invoice = (await requestPayment()).body.data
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
  const res = await call('PUT', `/our-invoices/${invoice.id}/status`)
  await assertNotMoved(res, 400, 'Choose where to move this invoice')
  assert.deepEqual(allRows(), before)
})

test('moving an unknown or non-numeric id returns 404', async () => {
  for (const id of [999999, 'abc']) {
    await assertNotMoved(await move(id, 'generated', 'sent'), 404, 'Invoice not found')
  }
})

test('moving from a status the invoice no longer has returns 409', async () => {
  const invoice = (await requestPayment()).body.data
  const before = allRows()
  const res = await move(invoice.id, 'sent', 'received')
  await assertNotMoved(res, 409, 'This invoice has already been moved. Refresh the page.')
  assert.deepEqual(allRows(), before)
})

test('moving an AFF invoice to sent leaves its revenue row unchanged', async () => {
  const invoice = await fixFeeInvoice(newDeal(), 100)
  const before = await revenue()
  assert.equal(before.length, 1)
  const res = await call('PUT', `/invoices/${invoice.id}/status`, {
    body: { from: 'generated', to: 'sent' },
  })
  assert.equal(res.status, 200, res.body.error)
  assert.deepEqual(await revenue(), before)
})
