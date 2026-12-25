import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-clients-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')

const REQUIRED = {
  username: 'ninja',
  streamer: 'Tyler',
  channel_url: 'https://twitch.tv/ninja',
  deal_model: 'hybrid',
  type: 'monthly',
  crypto_brands: false,
  payment_type: 'bank',
  main_geo: 'US',
}

let server
let baseUrl
let cookie

before(async () => {
  const { lastInsertRowid } = getDb()
    .prepare('INSERT INTO users (email) VALUES (?)')
    .run('admin@example.com')
  const token = jwt.sign({ userId: lastInsertRowid, purpose: 'session' }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
  })
  cookie = `token=${token}`
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  baseUrl = `http://127.0.0.1:${server.address().port}/api/clients`
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

async function call(method, { body, auth = true } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (auth) headers.cookie = cookie
  const res = await fetch(baseUrl, { method, headers, body: body && JSON.stringify(body) })
  return { status: res.status, body: await res.json() }
}

const create = overrides => call('POST', { body: { ...REQUIRED, ...overrides } })

async function assertRejected(overrides, error) {
  const res = await create(overrides)
  assert.equal(res.status, 400, JSON.stringify(overrides))
  assert.deepEqual(res.body, { data: null, error })
}

test('GET and POST without a cookie return 401', async () => {
  for (const res of [await call('GET', { auth: false }), await call('POST', { body: REQUIRED, auth: false })]) {
    assert.equal(res.status, 401)
    assert.equal(res.body.data, null)
  }
})

test('GET with no clients returns an empty list', async () => {
  const res = await call('GET')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: [], error: null })
})

test('a full POST returns the client, which GET then lists', async () => {
  const full = {
    ...REQUIRED,
    telegram_contact: '@tyler',
    instagram_url: 'https://instagram.com/ninja',
    discord_url: 'https://discord.gg/ninja',
    telegram_url: 'https://t.me/ninja',
    crypto_brands: true,
    other_geos: ['CA', 'GB'],
  }
  const res = await call('POST', { body: full })
  assert.equal(res.status, 201)
  assert.equal(res.body.error, null)

  const { id, created_at, updated_at, ...fields } = res.body.data
  assert.deepEqual(fields, full)
  assert.ok(id && created_at && updated_at)

  const list = await call('GET')
  assert.deepEqual(list.body.data, [res.body.data])
})

test('a newer client is listed first', async () => {
  const res = await create({ username: 'second' })
  const list = await call('GET')
  assert.equal(list.body.data.length, 2)
  assert.deepEqual(list.body.data[0], res.body.data)
})

test('only the required fields gives null optionals and no other GEOs', async () => {
  const { status, body } = await create({ telegram_contact: '  ', instagram_url: '' })
  assert.equal(status, 201)
  for (const key of ['telegram_contact', 'instagram_url', 'discord_url', 'telegram_url']) {
    assert.equal(body.data[key], null, key)
  }
  assert.deepEqual(body.data.other_geos, [])
  assert.equal(body.data.crypto_brands, false)
})

test('a link without a scheme gets https://', async () => {
  const res = await create({ channel_url: '  twitch.tv/name ' })
  assert.equal(res.body.data.channel_url, 'https://twitch.tv/name')
})

test('unsafe or malformed links are rejected', async () => {
  for (const channel_url of ['javascript:alert(1)', 'ftp://example.com', '@handle', 'data:text/html,x', 5]) {
    await assertRejected({ channel_url }, 'Link to Channel is not a valid link')
  }
  await assertRejected({ instagram_url: 'javascript://a.com/%0Aalert(1)' }, 'Link to Instagram is not a valid link')
  for (const channel_url of ['name@gmail.com', 'mailto:name@gmail.com', 'https://youtube.com@example.com']) {
    await assertRejected({ channel_url }, 'Link to Channel is not a valid link')
  }
  await assertRejected({ discord_url: 'localhost' }, 'Link to Discord is not a valid link')
  await assertRejected({ telegram_url: `t.me/${'a'.repeat(500)}` }, 'Link to Telegram is not a valid link')
})

test('each missing required field returns its message', async () => {
  const messages = {
    username: 'Username is required',
    streamer: 'Streamer is required',
    channel_url: 'Link to Channel is required',
    deal_model: 'Choose a deal model',
    type: 'Choose a type',
    crypto_brands: 'Choose Yes or No for Crypto Brands',
    payment_type: 'Choose a payment type',
    main_geo: 'Choose a main GEO',
  }
  for (const [key, message] of Object.entries(messages)) {
    await assertRejected({ [key]: undefined }, message)
  }
})

test('invalid values are rejected', async () => {
  await assertRejected({ username: 'a'.repeat(101) }, 'Username must be 100 characters or fewer')
  await assertRejected({ streamer: 'a'.repeat(101) }, 'Streamer must be 100 characters or fewer')
  await assertRejected({ telegram_contact: 5 }, 'Telegram Contact is not valid')
  await assertRejected({ deal_model: 'revshare' }, 'Choose a deal model')
  await assertRejected({ crypto_brands: 'yes' }, 'Choose Yes or No for Crypto Brands')
  await assertRejected({ main_geo: 'XX' }, 'Choose a main GEO')
  await assertRejected({ other_geos: ['XX'] }, 'Other GEOs contains an unknown country')
  await assertRejected({ other_geos: 'DE' }, 'Other GEOs contains an unknown country')
})

test('other GEOs drops duplicates and the main GEO', async () => {
  const res = await create({ main_geo: 'FR', other_geos: ['DE', 'DE', 'FR'] })
  assert.deepEqual(res.body.data.other_geos, ['DE'])
})

test('a POST with no body returns 400', async () => {
  const res = await call('POST')
  assert.equal(res.status, 400)
  assert.deepEqual(res.body, { data: null, error: 'Username is required' })
})
