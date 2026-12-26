import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const PASSWORD = 'correct horse battery'
const NO_MATCH = 'This link does not match that email, or it has expired. Ask your admin for a new link.'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-invite-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
})

const { app } = await import('../app.js')
const { getDb } = await import('../db/database.js')
const { setInitialPassword } = await import('../services/users.service.js')
const { createManager, renewInvite } = await import('../services/managers.service.js')

let server
let baseUrl

before(async () => {
  await new Promise((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', error => (error ? reject(error) : resolve()))
  })
  baseUrl = `http://127.0.0.1:${server.address().port}/api/auth`
})

after(() => {
  server.closeAllConnections()
  server.close()
  getDb().close()
  rmSync(tmpDir, { recursive: true, force: true })
})

let calls = 0

// Each call comes from its own address, so the rate limits never cut the file short.
async function call(method, route, { body, cookie } = {}) {
  calls += 1
  const headers = { 'x-forwarded-for': `10.0.0.${calls}` }
  if (body) headers['content-type'] = 'application/json'
  if (cookie) headers.cookie = cookie
  const res = await fetch(baseUrl + route, { method, headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  assert.doesNotMatch(text, /password_hash|invite_token_hash/)
  return { status: res.status, body: JSON.parse(text), cookies: res.headers.getSetCookie() }
}

// The "name=value" pair of a cookie the response set; clearing one does not count.
const cookiePair = (cookies, name) =>
  cookies.map(c => c.split(';')[0]).find(c => c.startsWith(`${name}=`) && c !== `${name}=`)

let counter = 0

function newManager() {
  counter += 1
  const email = `manager${counter}@example.com`
  const { manager, invite_token } = createManager({ name: 'Sam', email })
  return { id: manager.id, email, token: invite_token }
}

const row = id => getDb().prepare('SELECT * FROM users WHERE id = ?').get(id)

test('a missing, blank or non-string token or email returns 400', async () => {
  const { email, token } = newManager()
  for (const body of [
    undefined,
    { email },
    { token },
    { token: '  ', email },
    { token, email: '  ' },
    { token: 5, email },
    { token, email: [email] },
  ]) {
    const res = await call('POST', '/invite', { body })
    assert.equal(res.status, 400, JSON.stringify(body))
    assert.deepEqual(res.body, { data: null, error: 'Enter your email' })
    assert.deepEqual(res.cookies, [])
  }
})

test('every failed check gives the same 401 and sets no cookie', async () => {
  const open = newManager()
  const other = newManager()
  const expired = newManager()
  getDb()
    .prepare("UPDATE users SET invite_expires_at = datetime('now', '-1 minute') WHERE id = ?")
    .run(expired.id)
  const inactive = newManager()
  getDb().prepare('UPDATE users SET active = 0 WHERE id = ?').run(inactive.id)
  const renewed = newManager()
  renewInvite(renewed.id)

  for (const [reason, body] of [
    ['wrong token', { token: 'x'.repeat(43), email: open.email }],
    ['wrong email', { token: open.token, email: other.email }],
    ['expired invite', { token: expired.token, email: expired.email }],
    ['inactive manager', { token: inactive.token, email: inactive.email }],
    ['renewed link', { token: renewed.token, email: renewed.email }],
  ]) {
    const res = await call('POST', '/invite', { body })
    assert.equal(res.status, 401, reason)
    assert.deepEqual(res.body, { data: null, error: NO_MATCH }, reason)
    assert.deepEqual(res.cookies, [], reason)
  }
})

test('the token with the email in another case starts setup without a session', async () => {
  const { id, email, token } = newManager()
  const res = await call('POST', '/invite', { body: { token, email: `  ${email.toUpperCase()}  ` } })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: { name: 'Sam' }, error: null })
  assert.ok(cookiePair(res.cookies, 'setup_token'))
  assert.equal(cookiePair(res.cookies, 'token'), undefined)
  // The invite is still open, so the link can be opened again.
  assert.ok(row(id).invite_token_hash)
  assert.equal((await call('POST', '/invite', { body: { token, email } })).status, 200)
})

test('a manager can go from the link to a password and sign in', async () => {
  const { id, email, token } = newManager()
  const redeemed = await call('POST', '/invite', { body: { token, email } })
  assert.equal(redeemed.status, 200)

  const saved = await call('POST', '/set-password', {
    body: { password: PASSWORD, invite_token: token },
    cookie: cookiePair(redeemed.cookies, 'setup_token'),
  })
  assert.equal(saved.status, 200)
  const me = await call('GET', '/me', { cookie: cookiePair(saved.cookies, 'token') })
  assert.equal(me.body.data.role, 'manager')
  assert.equal(me.body.data.email, email)

  const login = await call('POST', '/login', { body: { email, password: PASSWORD } })
  assert.equal(login.status, 200)
  assert.ok(cookiePair(login.cookies, 'token'))

  const again = await call('POST', '/invite', { body: { token, email } })
  assert.equal(again.status, 401)
  assert.deepEqual(again.body, { data: null, error: NO_MATCH })
  assert.equal(row(id).invite_token_hash, null)
})

test('a manager without a password cannot sign in', async () => {
  const { email, token } = newManager()
  for (const password of [token, PASSWORD]) {
    const res = await call('POST', '/login', { body: { email, password } })
    assert.equal(res.status, 401)
    assert.deepEqual(res.body, { data: null, error: 'Invalid credentials' })
    assert.deepEqual(res.cookies, [])
  }
})

// Opens a link and returns the setup cookie it grants.
async function redeem({ email, token }) {
  const res = await call('POST', '/invite', { body: { token, email } })
  return cookiePair(res.cookies, 'setup_token')
}

async function assertRefused(cookie, body) {
  const res = await call('POST', '/set-password', { body, cookie })
  assert.equal(res.status, 401)
  assert.deepEqual(res.body, { data: null, error: 'Your setup session has expired. Start again.' })
  assert.deepEqual(res.cookies, [])
}

test('a new link stops a password setup already started with the old one', async () => {
  const manager = newManager()
  const cookie = await redeem(manager)
  const { invite_token } = renewInvite(manager.id)

  for (const token of [manager.token, undefined]) {
    await assertRefused(cookie, { password: PASSWORD, invite_token: token })
  }
  assert.equal(row(manager.id).password_hash, null)

  const fresh = await redeem({ email: manager.email, token: invite_token })
  const saved = await call('POST', '/set-password', { body: { password: PASSWORD, invite_token }, cookie: fresh })
  assert.equal(saved.status, 200)
})

test('a setup cookie from one invite cannot be used with another', async () => {
  const first = newManager()
  const second = newManager()
  // The second tab overwrites the cookie the first one was given.
  const cookie = await redeem(second)

  await assertRefused(cookie, { password: PASSWORD, invite_token: first.token })
  await assertRefused(cookie, { password: PASSWORD })
  await assertRefused(cookie, { password: PASSWORD, invite_token: 5 })
  assert.equal(row(first.id).password_hash, null)
  assert.equal(row(second.id).password_hash, null)
})

test('a password is not saved if the invite changed after it was checked', async () => {
  const { id } = newManager()
  const checked = row(id).invite_token_hash
  renewInvite(id)
  assert.equal(await setInitialPassword(id, PASSWORD, checked), false)
  assert.equal(row(id).password_hash, null)
})
