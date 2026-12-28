import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import Database from 'better-sqlite3'
import jwt from 'jsonwebtoken'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-client-status-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

// The clients table as it was before status, with one client. It has to exist before the first
// getDb() call, so that call runs the migration on it.
const oldDb = new Database(process.env.DB_PATH)
oldDb.exec(`
  CREATE TABLE clients (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    username         TEXT NOT NULL,
    streamer         TEXT NOT NULL,
    telegram_contact TEXT,
    channel_url      TEXT NOT NULL,
    instagram_url    TEXT,
    discord_url      TEXT,
    telegram_url     TEXT,
    deal_model       TEXT NOT NULL,
    type             TEXT NOT NULL,
    crypto_brands    INTEGER NOT NULL,
    payment_type     TEXT NOT NULL,
    main_geo         TEXT NOT NULL,
    other_geos       TEXT NOT NULL DEFAULT '[]',
    created_at       TEXT DEFAULT (datetime('now')),
    updated_at       TEXT DEFAULT (datetime('now'))
  )
`)
oldDb
  .prepare(
    `INSERT INTO clients (username, streamer, channel_url, deal_model, type, crypto_brands,
       payment_type, main_geo)
     VALUES ('old', 'Old Timer', 'https://twitch.tv/old', 'hybrid', 'monthly', 0, 'bank', 'US')`,
  )
  .run()
oldDb.close()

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

const NOT_FOUND = { data: null, error: 'Client not found' }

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

async function call(method, { body, auth = true, path: urlPath = '' } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (auth) headers.cookie = cookie
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}

const setStatus = (id, body, options) => call('PUT', { path: `/${id}/status`, body, ...options })

// Usernames and streamers are unique, so each call gets its own.
let created = 0
const create = async overrides => {
  created += 1
  const names = { username: `ninja${created}`, streamer: `Tyler${created}` }
  const res = await call('POST', { body: { ...REQUIRED, ...names, ...overrides } })
  assert.equal(res.status, 201)
  return res.body.data
}

// The client as both GET routes give it.
async function stored(id) {
  const one = (await call('GET', { path: `/${id}` })).body.data
  const listed = (await call('GET')).body.data.find(client => client.id === id)
  assert.deepEqual(listed, one)
  return one
}

test('the migration keeps the row and makes it a client with no reason', async () => {
  const { data } = (await call('GET')).body
  assert.equal(data.length, 1)
  assert.equal(data[0].username, 'old')
  assert.equal(data[0].status, 'client')
  assert.equal(data[0].status_reason, null)
})

test('PUT status without a cookie returns 401 and changes nothing', async () => {
  const client = await create()
  const res = await setStatus(client.id, { status: 'fraud', reason: 'x' }, { auth: false })
  assert.equal(res.status, 401)
  assert.equal(res.body.data, null)
  assert.deepEqual(await stored(client.id), client)
})

test('a POSTed client has status client, even if the body says fraud', async () => {
  const client = await create({ status: 'fraud', status_reason: 'x', reason: 'x' })
  assert.equal(client.status, 'client')
  assert.equal(client.status_reason, null)
})

test('stopped and fraud store the trimmed reason, which both GET routes return', async () => {
  for (const status of ['stopped', 'fraud']) {
    const client = await create()
    const res = await setStatus(client.id, { status, reason: '  Fake views \n' })
    assert.equal(res.status, 200)
    assert.equal(res.body.error, null)
    assert.equal(res.body.data.status, status)
    assert.equal(res.body.data.status_reason, 'Fake views')
    assert.deepEqual(await stored(client.id), res.body.data)
  }
})

test('fraud becomes stopped with a new reason, and client clears the reason', async () => {
  const { id } = await create()
  await setStatus(id, { status: 'fraud', reason: 'first' })

  const stopped = await setStatus(id, { status: 'stopped', reason: 'second' })
  assert.equal(stopped.body.data.status, 'stopped')
  assert.equal(stopped.body.data.status_reason, 'second')

  const back = await setStatus(id, { status: 'client', reason: 'ignored' })
  assert.equal(back.status, 200)
  assert.equal(back.body.data.status, 'client')
  assert.equal(back.body.data.status_reason, null)
  assert.deepEqual(await stored(id), back.body.data)
})

test('invalid bodies return 400 and change nothing', async () => {
  const client = await create()
  const unknown = 'Choose Client, Stopped or Fraud'
  const required = 'Reason is required'
  const tooLong = 'Reason must be 500 characters or fewer'
  for (const [body, error] of [
    [undefined, unknown],
    [{ status: 'prospect', reason: 'x' }, unknown],
    [{ status: 'fraud' }, required],
    [{ status: 'stopped', reason: '   ' }, required],
    [{ status: 'fraud', reason: 5 }, tooLong],
    [{ status: 'fraud', reason: 'a'.repeat(501) }, tooLong],
  ]) {
    const res = await setStatus(client.id, body)
    assert.equal(res.status, 400, JSON.stringify(body))
    assert.deepEqual(res.body, { data: null, error })
  }
  assert.deepEqual(await stored(client.id), client)
})

test('a reason of 500 characters is accepted', async () => {
  const { id } = await create()
  const reason = 'a'.repeat(500)
  const res = await setStatus(id, { status: 'stopped', reason })
  assert.equal(res.status, 200)
  assert.equal(res.body.data.status_reason, reason)
})

test('PUT status on an unknown or non-numeric id returns 404', async () => {
  for (const id of [999999, 'abc']) {
    const res = await setStatus(id, { status: 'fraud', reason: 'x' })
    assert.equal(res.status, 404, String(id))
    assert.deepEqual(res.body, NOT_FOUND)
  }
})

test('PUT of the client fields keeps the status and the reason', async () => {
  const client = await create()
  await setStatus(client.id, { status: 'fraud', reason: 'Fake views' })
  const body = {
    ...REQUIRED,
    username: client.username,
    streamer: client.streamer,
    status: 'client',
    status_reason: null,
  }
  const res = await call('PUT', { path: `/${client.id}`, body })
  assert.equal(res.status, 200)
  assert.equal(res.body.data.status, 'fraud')
  assert.equal(res.body.data.status_reason, 'Fake views')
})
