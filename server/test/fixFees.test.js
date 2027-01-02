import { after, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-fix-fees-'))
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
  for (const table of ['deal_accumulations', 'deal_invoices', 'invoices', 'deals']) {
    getDb().prepare(`DELETE FROM ${table}`).run()
  }
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

function addBrand(brand) {
  const value = validateBrand({
    brand,
    base_url: 'https://brand.example.com/',
    main_geos: ['US'],
    payment_type: 'bank',
    currency: 'USD',
    company_name: `${brand} Ltd`,
    company_address: '1 Main Street',
    tax_id: 'TAX-1',
  }).value
  return createBrand(value).id
}

const dealBody = ({ client = first, receiver = 'talents', fix_fee = 1000, brand_id = acme } = {}) => ({
  client_id: client.id,
  brand_id,
  fix_fee,
  revenue_recipient: 'client',
  payment_recipient: receiver,
  payment_method_id: receiver === 'streamer' ? client.method : null,
})

const addDeal = options => createDeal(validateDeal(dealBody(options)).value).id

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
  const newInvoice = url.startsWith('/api/deal-invoices') || /^\/api\/fix-fees\/.*invoices$/.test(url)
  if (newInvoice) assert.ok(!text.includes('talents_share'), text)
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

const DEALS = '/api/fix-fees/deals'
const ACCUMULATE = '/api/fix-fees/deals/accumulate'
const INVOICE = '/api/fix-fees/deals/invoices'
const ACCUMULATED = '/api/fix-fees/accumulated'
const GROUP_INVOICE = '/api/fix-fees/accumulated/invoices'
const TOO_MUCH = 'Invoice Amount cannot be more than the available amount'

const talentsInvoice = (deal_id, amount) => ({
  deal_id,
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

const balances = async () =>
  (await get(DEALS)).map(row => [row.invoiced, row.accumulated, row.balance])

test('every route needs a session', async () => {
  for (const [method, url] of [
    ['GET', DEALS],
    ['POST', ACCUMULATE],
    ['POST', INVOICE],
    ['GET', ACCUMULATED],
    ['POST', GROUP_INVOICE],
    ['GET', '/api/deal-invoices/1'],
    ['GET', '/api/deal-invoices'],
    ['PUT', '/api/deal-invoices/1/status'],
    ['DELETE', '/api/deal-invoices/1'],
  ]) {
    const res = await call(method, url, ['POST', 'PUT'].includes(method) ? {} : undefined, null)
    assert.equal(res.status, 401, `${method} ${url}`)
  }
})

test('the list has every deal with a Fix Fee, newest first, with 10% rounded to cents', async () => {
  const older = addDeal({ fix_fee: 100.05 })
  addDeal({ fix_fee: 0 })
  const newer = addDeal({ client: second, receiver: 'streamer', fix_fee: 333.33 })
  const [row, other, ...rest] = await get(DEALS)
  assert.equal(rest.length, 0)
  assert.equal(other.deal_id, older)
  assert.equal(other.talents_share, 10.01)
  const { created_at, ...fields } = row
  assert.ok(created_at)
  assert.deepEqual(fields, {
    deal_id: newer,
    client_id: second.id,
    username: 'shroud',
    streamer: 'Mike',
    brand_id: acme,
    brand: 'Acme',
    currency: 'USD',
    fix_fee: 333.33,
    talents_share: 33.33,
    receiver: 'streamer',
    payment_method_id: second.method,
    invoiced: 0,
    accumulated: 0,
    balance: 333.33,
    missing_brand_fields: [],
  })
})

test('old invoices do not reduce the balance, and new ones are not listed in the old flow', async () => {
  const id = addDeal()
  await post('/api/invoices/fix-fees', talentsInvoice(id, 400))
  assert.deepEqual(await balances(), [[0, 0, 1000]])
  const oldList = await get('/api/invoices')
  await post(INVOICE, talentsInvoice(id, 1000))
  assert.deepEqual(await get('/api/invoices'), oldList)
  const [old] = await get('/api/invoices/fix-fees')
  assert.deepEqual([old.invoiced, old.balance], [400, 600])
})

test('a partial invoice and then the rest accumulated spend the Fix Fee once', async () => {
  const id = addDeal({ fix_fee: 0.3 })
  const invoice = await post(INVOICE, talentsInvoice(id, 0.1))
  assert.deepEqual(
    [invoice.number.slice(0, 3), invoice.kind, invoice.grouped, invoice.status, invoice.amount],
    ['IN-', 'fix_fee', false, 'generated', 0.1],
  )
  assert.equal(invoice.payment_details, undefined)
  await assertRefused(INVOICE, talentsInvoice(id, 0.21), 400, TOO_MUCH)
  assert.deepEqual(await post(ACCUMULATE, { deal_id: id }), { deal_id: id })
  assert.deepEqual(await balances(), [[0.1, 0.2, 0]])
  await assertRefused(ACCUMULATE, { deal_id: id }, 400, 'This deal has no balance to accumulate')
  await assertRefused(INVOICE, talentsInvoice(id, 0.01), 400, TOO_MUCH)

  const res = await call('GET', `/api/deal-invoices/${invoice.id}`)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(res.body.data.company_name, 'Acme Ltd')
  assert.equal(res.body.data.payment_details.company, 'Talents Ltd')
  assert.ok(!res.text.includes('talents_share'))
  for (const unknown of ['999999', 'abc']) {
    const missing = await call('GET', `/api/deal-invoices/${unknown}`)
    assert.deepEqual([missing.status, missing.body.error], [404, 'Invoice not found'])
  }
})

test('accumulating and invoicing refuse in order', async () => {
  const none = addDeal({ fix_fee: 0 })
  const id = addDeal()
  for (const url of [ACCUMULATE, INVOICE]) {
    await assertRefused(url, {}, 400, 'Choose a deal')
    await assertRefused(url, { deal_id: 999999 }, 404, 'Deal not found')
    await assertRefused(url, { deal_id: none }, 400, 'This deal has no Fix Fee')
  }
  await assertRefused(
    INVOICE,
    { deal_id: id, receiver: 'streamer', payment_method_id: first.method, amount: 1 },
    400,
    'The receiver does not match the deal',
  )
  getDb().prepare('UPDATE deals SET payment_recipient = NULL WHERE id = ?').run(id)
  await assertRefused(
    ACCUMULATE,
    { deal_id: id },
    400,
    'Set who receives the payment on the deal first',
  )
})

test('Talents amounts of a brand are one group, and each client has its own', async () => {
  for (const client of [first, second]) {
    for (const receiver of ['talents', 'streamer']) {
      await post(ACCUMULATE, { deal_id: addDeal({ client, receiver, fix_fee: 100.05 }) })
    }
  }
  const rows = await get(ACCUMULATED)
  assert.deepEqual(
    rows.map(row => [row.receiver, row.client_id, row.streamer, row.amount, row.talents_share]),
    [
      ['streamer', second.id, 'Mike', 100.05, 10.01],
      ['streamer', first.id, 'Tyler', 100.05, 10.01],
      ['talents', null, null, 200.1, 20.01],
    ],
  )
  assert.deepEqual(
    rows.map(row => [row.username, row.payment_method_id]),
    [
      ['shroud', second.method],
      ['ninja', first.method],
      [null, null],
    ],
  )

  const own = await post(GROUP_INVOICE, {
    brand_id: acme,
    client_id: second.id,
    currency: 'USD',
    receiver: 'streamer',
    payment_method_id: second.method,
    amount: 100.05,
  })
  assert.equal(own.streamer, 'Mike')
  const shared = await post(GROUP_INVOICE, talentsGroup(200.1))
  assert.equal(shared.streamer, 'Tyler, Mike')
  assert.deepEqual(
    (await get(ACCUMULATED)).map(row => row.client_id),
    [first.id],
  )
})

test('a group is invoiced in parts, settles at 0 and then starts a new total', async () => {
  await post(ACCUMULATE, { deal_id: addDeal({ fix_fee: 100 }) })
  for (const body of [{}, { ...talentsGroup(1), receiver: 'nobody' }]) {
    await assertRefused(GROUP_INVOICE, body, 400, 'Choose a brand')
  }
  await assertRefused(
    GROUP_INVOICE,
    { ...talentsGroup(1), currency: 'EUR' },
    404,
    'Nothing is accumulated for this brand',
  )

  const part = await post(GROUP_INVOICE, talentsGroup(30))
  assert.equal(part.grouped, true)
  let [row] = await get(ACCUMULATED)
  assert.deepEqual([row.amount, row.balance], [100, 70])
  await assertRefused(GROUP_INVOICE, talentsGroup(70.01), 400, TOO_MUCH)

  const last = await post(GROUP_INVOICE, talentsGroup(70))
  assert.deepEqual(await get(ACCUMULATED), [])
  for (const table of ['deal_invoices', 'deal_accumulations']) {
    const settled = getDb().prepare(`SELECT DISTINCT settled_by FROM ${table}`).pluck().all()
    assert.deepEqual(settled, [last.id], table)
  }

  await post(ACCUMULATE, { deal_id: addDeal({ fix_fee: 40 }) })
  ;[row] = await get(ACCUMULATED)
  assert.deepEqual([row.amount, row.balance], [40, 40])
})

test('a deal used in the new flow cannot be deleted, moved or lowered below what is spent', async () => {
  const id = addDeal()
  await post(INVOICE, talentsInvoice(id, 100))
  await post(ACCUMULATE, { deal_id: id })

  const deleted = await call('DELETE', `/api/deals/${id}`)
  assert.deepEqual(
    [deleted.status, deleted.body.error],
    [409, 'This deal is used in Revenue or Fix Fees and cannot be deleted.'],
  )
  for (const change of [{ client: second }, { brand_id: addBrand('Globex') }]) {
    const moved = await call('PUT', `/api/deals/${id}`, dealBody(change))
    assert.deepEqual(
      [moved.status, moved.body.error],
      [409, 'This deal is used in Revenue or Fix Fees, so its client and brand cannot be changed.'],
    )
  }
  const lowered = await call('PUT', `/api/deals/${id}`, dealBody({ fix_fee: 999.99 }))
  assert.deepEqual(
    [lowered.status, lowered.body.error],
    [409, 'Fix Fee cannot be lower than the amount already invoiced (1,000).'],
  )

  const raised = await call('PUT', `/api/deals/${id}`, dealBody({ fix_fee: 1200 }))
  assert.equal(raised.status, 200, raised.text)
  await post(ACCUMULATE, { deal_id: id })
  assert.deepEqual(await balances(), [[100, 1100, 0]])
})

const PAYMENTS = '/api/deal-invoices'

const move = (id, from, to) => call('PUT', `${PAYMENTS}/${id}/status`, { from, to })
const remove = id => call('DELETE', `${PAYMENTS}/${id}`)

test('Payments lists the new invoices, newest first, and moves them one step at a time', async () => {
  const id = addDeal()
  const one = await post(INVOICE, talentsInvoice(id, 100))
  await post(ACCUMULATE, { deal_id: id })
  const group = await post(GROUP_INVOICE, talentsGroup(50))

  const res = await call('GET', PAYMENTS)
  assert.deepEqual(
    res.body.data.map(row => [row.id, row.grouped, row.status, row.username]),
    [
      [group.id, true, 'generated', null],
      [one.id, false, 'generated', 'ninja'],
    ],
  )
  assert.ok(!res.text.includes('payment_details'))

  assert.equal((await move(one.id, 'generated', 'received')).status, 400)
  assert.deepEqual((await move(one.id, 'generated', 'sent')).body, { data: { id: one.id }, error: null })
  assert.equal((await move(one.id, 'generated', 'sent')).status, 409)
  assert.equal((await move(one.id, 'sent', 'received')).status, 200)
  assert.equal((await move(999999, 'generated', 'sent')).status, 404)
})

test('deleting a Generated or Sent invoice returns its amount, and a Received one stays', async () => {
  const id = addDeal()
  const generated = await post(INVOICE, talentsInvoice(id, 100))
  const sent = await post(INVOICE, talentsInvoice(id, 200))
  const received = await post(INVOICE, talentsInvoice(id, 300))
  await move(sent.id, 'generated', 'sent')
  await move(received.id, 'generated', 'sent')
  await move(received.id, 'sent', 'received')

  assert.equal((await remove(received.id)).status, 409)
  assert.equal((await remove(generated.id)).status, 200)
  assert.equal((await remove(sent.id)).status, 200)
  assert.deepEqual(await balances(), [[300, 0, 700]])
  assert.equal((await remove(sent.id)).status, 404)
})

test('deleting an invoice of a settled group reopens the group, joined with what came later', async () => {
  const deal = addDeal({ fix_fee: 1000 })
  await post(ACCUMULATE, { deal_id: deal })
  const part = await post(GROUP_INVOICE, talentsGroup(400))
  const rest = await post(GROUP_INVOICE, talentsGroup(600))
  assert.deepEqual(await get(ACCUMULATED), [])

  addDeal({ client: second, fix_fee: 50 })
  await post(ACCUMULATE, { deal_id: (await get(DEALS))[0].deal_id })

  // The first part, not the invoice that settled the group.
  assert.equal((await remove(part.id)).status, 200)
  const [open] = await get(ACCUMULATED)
  assert.deepEqual([open.amount, open.balance], [1050, 450])

  // The remaining invoice still counts, and the group settles again at 0.
  await post(GROUP_INVOICE, talentsGroup(450))
  assert.deepEqual(await get(ACCUMULATED), [])
  assert.equal((await remove(rest.id)).status, 200)
  assert.deepEqual((await get(ACCUMULATED)).map(row => row.balance), [600])
})

test('a deal invoice covered by a Talents invoice cannot be deleted', async () => {
  const invoice = await post(INVOICE, talentsInvoice(addDeal(), 100))
  const { lastInsertRowid } = getDb()
    .prepare(
      `INSERT INTO talents_invoices (
         brand_id, streamer, brand, company_name, company_address, tax_id, payment_type,
         payment_details, client_revenue, amount, currency
       ) VALUES (?, 'Tyler', 'Acme', 'Acme Ltd', '1 Main Street', 'TAX-1', 'bank', '{}', 100, 10, 'USD')`,
    )
    .run(acme)
  const cover = getDb().prepare('UPDATE deal_invoices SET talents_invoice_id = ? WHERE id = ?')
  cover.run(lastInsertRowid, invoice.id)
  const number = `TR-${String(lastInsertRowid).padStart(5, '0')}`
  const refused = async error => {
    const res = await remove(invoice.id)
    assert.deepEqual([res.status, res.body], [409, { data: null, error }])
  }

  await refused(`This invoice is part of Talents invoice ${number}. Return that one to Balance first.`)
  getDb().prepare("UPDATE talents_invoices SET status = 'paid' WHERE id = ?").run(lastInsertRowid)
  await refused(
    `This invoice is part of Talents invoice ${number}, which is paid, so it cannot be deleted.`,
  )

  cover.run(null, invoice.id)
  assert.equal((await remove(invoice.id)).status, 200)
  getDb().prepare('DELETE FROM talents_invoices WHERE id = ?').run(lastInsertRowid)
})
