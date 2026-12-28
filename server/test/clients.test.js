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

async function call(method, { body, auth = true, id } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (auth) headers.cookie = cookie
  const url = id === undefined ? baseUrl : `${baseUrl}/${id}`
  const res = await fetch(url, { method, headers, body: body && JSON.stringify(body) })
  return { status: res.status, body: await res.json() }
}

// Usernames and streamers are unique, so each call gets its own.
let created = 0
const create = overrides => {
  created += 1
  const names = { username: `${REQUIRED.username}${created}`, streamer: `${REQUIRED.streamer}${created}` }
  return call('POST', { body: { ...REQUIRED, ...names, ...overrides } })
}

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
  assert.deepEqual(fields, { ...full, status: 'client', status_reason: null })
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

const NOT_FOUND = { data: null, error: 'Client not found' }

const stored = async id => (await call('GET')).body.data.find(client => client.id === id)

test('GET by id returns that client', async () => {
  const { data } = (await create()).body
  const res = await call('GET', { id: data.id })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data, error: null })
})

test('GET by id without a cookie returns 401', async () => {
  const { data } = (await create()).body
  const res = await call('GET', { id: data.id, auth: false })
  assert.equal(res.status, 401)
  assert.equal(res.body.data, null)
})

test('GET with an unknown or non-numeric id returns 404', async () => {
  for (const id of [999999, 'abc']) {
    const res = await call('GET', { id })
    assert.equal(res.status, 404, String(id))
    assert.deepEqual(res.body, NOT_FOUND)
  }
})

test('PUT and DELETE without a cookie return 401 and change nothing', async () => {
  const { data } = (await create()).body
  const before = (await call('GET')).body.data
  for (const res of [
    await call('PUT', { id: data.id, body: { ...REQUIRED, username: 'intruder' }, auth: false }),
    await call('DELETE', { id: data.id, auth: false }),
  ]) {
    assert.equal(res.status, 401)
    assert.equal(res.body.data, null)
  }
  assert.deepEqual((await call('GET')).body.data, before)
})

test('PUT replaces the fields, keeps id and created_at, and GET shows the change', async () => {
  const { data } = (await create()).body
  // Backdated so a new updated_at is visible within the same second.
  getDb()
    .prepare("UPDATE clients SET created_at = '2020-01-01 00:00:00', updated_at = '2020-01-01 00:00:00' WHERE id = ?")
    .run(data.id)
  const replacement = {
    username: 'shroud',
    streamer: 'Mike',
    telegram_contact: '@mike',
    channel_url: 'https://twitch.tv/shroud',
    instagram_url: 'https://instagram.com/shroud',
    discord_url: 'https://discord.gg/shroud',
    telegram_url: 'https://t.me/shroud',
    deal_model: 'hybrid',
    type: 'monthly',
    crypto_brands: true,
    payment_type: 'bank',
    main_geo: 'CA',
    other_geos: ['US', 'GB'],
  }
  const res = await call('PUT', { id: data.id, body: { ...replacement, id: 9999, created_at: 'x' } })
  assert.equal(res.status, 200)
  assert.equal(res.body.error, null)

  const { id, created_at, updated_at, ...fields } = res.body.data
  assert.deepEqual(fields, { ...replacement, status: 'client', status_reason: null })
  assert.equal(id, data.id)
  assert.equal(created_at, '2020-01-01 00:00:00')
  assert.notEqual(updated_at, '2020-01-01 00:00:00')
  assert.deepEqual(await stored(data.id), res.body.data)
})

test('PUT that leaves out an optional link stores null', async () => {
  const { data } = (await create({ instagram_url: 'https://instagram.com/ninja' })).body
  const body = { ...REQUIRED, username: data.username, streamer: data.streamer }
  const res = await call('PUT', { id: data.id, body })
  assert.equal(res.status, 200)
  assert.equal(res.body.data.instagram_url, null)
  assert.equal((await stored(data.id)).instagram_url, null)
})

test('PUT with an unsafe link returns 400 and leaves the row unchanged', async () => {
  const { data } = (await create()).body
  const res = await call('PUT', { id: data.id, body: { ...REQUIRED, channel_url: 'javascript:alert(1)' } })
  assert.equal(res.status, 400)
  assert.deepEqual(res.body, { data: null, error: 'Link to Channel is not a valid link' })
  assert.deepEqual(await stored(data.id), data)
})

test('PUT and DELETE on an unknown or non-numeric id return 404', async () => {
  const before = (await call('GET')).body.data
  for (const id of [999999, 'abc']) {
    for (const res of [await call('PUT', { id, body: REQUIRED }), await call('DELETE', { id })]) {
      assert.equal(res.status, 404, String(id))
      assert.deepEqual(res.body, NOT_FOUND)
    }
  }
  assert.deepEqual((await call('GET')).body.data, before)
})

test('DELETE removes only that client, and a second DELETE returns 404', async () => {
  const { data } = (await create()).body
  const before = (await call('GET')).body.data

  const res = await call('DELETE', { id: data.id })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: { id: data.id }, error: null })
  assert.deepEqual((await call('GET')).body.data, before.filter(client => client.id !== data.id))

  const again = await call('DELETE', { id: data.id })
  assert.equal(again.status, 404)
  assert.deepEqual(again.body, NOT_FOUND)
})

test('a link that is over 500 characters once encoded returns 400', async () => {
  const res = await create({ channel_url: `https://twitch.tv/${'я'.repeat(100)}` })
  assert.equal(res.status, 400)
  assert.deepEqual(res.body, { data: null, error: 'Link to Channel is not a valid link' })
})

const USERNAME_TAKEN = { data: null, error: 'This username is already used by another client' }
const STREAMER_TAKEN = { data: null, error: 'This streamer is already used by another client' }

async function assertTaken(send, expected) {
  const before = (await call('GET')).body.data
  const res = await send()
  assert.equal(res.status, 409)
  assert.deepEqual(res.body, expected)
  assert.deepEqual((await call('GET')).body.data, before)
}

test('POST with a username in use returns 409 and adds nothing', async () => {
  const { data } = (await create()).body
  await assertTaken(() => create({ username: data.username }), USERNAME_TAKEN)
})

test('POST with a streamer in use returns 409 and adds nothing', async () => {
  const { data } = (await create()).body
  await assertTaken(() => create({ streamer: data.streamer }), STREAMER_TAKEN)
})

test('the username is reported when both names are in use', async () => {
  const { data } = (await create()).body
  await assertTaken(() => create({ username: data.username, streamer: data.streamer }), USERNAME_TAKEN)
})

test('case and surrounding spaces are ignored, in any alphabet', async () => {
  assert.equal((await create({ username: 'Shadow', streamer: 'Nova' })).status, 201)
  await assertTaken(() => create({ username: '  sHADOW ' }), USERNAME_TAKEN)
  await assertTaken(() => create({ streamer: ' NOVA  ' }), STREAMER_TAKEN)

  const { status, body } = await create({ username: 'Иван', streamer: 'Пётр' })
  assert.equal(status, 201)
  assert.equal(body.data.username, 'Иван')
  await assertTaken(() => create({ username: ' ИВАН ' }), USERNAME_TAKEN)
  // Decomposed ё, which NFC joins back into one letter.
  await assertTaken(() => create({ streamer: ' ПЁТР '.normalize('NFD') }), STREAMER_TAKEN)
})

test("PUT to another client's username or streamer returns 409 and leaves the row unchanged", async () => {
  const other = (await create()).body.data
  const { data } = (await create()).body
  const own = { ...REQUIRED, username: data.username, streamer: data.streamer }
  await assertTaken(
    () => call('PUT', { id: data.id, body: { ...own, username: other.username.toUpperCase() } }),
    USERNAME_TAKEN,
  )
  await assertTaken(
    () => call('PUT', { id: data.id, body: { ...own, streamer: other.streamer.toUpperCase() } }),
    STREAMER_TAKEN,
  )
})

test("PUT keeps the client's own names, or changes only their case", async () => {
  const { data } = (await create()).body
  for (const change of [text => text, text => text.toUpperCase()]) {
    const names = { username: change(data.username), streamer: change(data.streamer) }
    const res = await call('PUT', { id: data.id, body: { ...REQUIRED, ...names } })
    assert.equal(res.status, 200)
    assert.equal(res.body.data.username, names.username)
    assert.equal(res.body.data.streamer, names.streamer)
  }
})

test("a username equal to another client's streamer is accepted", async () => {
  const { data } = (await create()).body
  assert.equal((await create({ username: data.streamer })).status, 201)
})

test('the names of a deleted client can be used again', async () => {
  const { data } = (await create()).body
  assert.equal((await call('DELETE', { id: data.id })).status, 200)
  assert.equal((await create({ username: data.username, streamer: data.streamer })).status, 201)
})
