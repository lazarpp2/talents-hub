import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const EMAIL = 'admin@example.com'
const SETUP_CODE = '0123456789abcdef0123456789abcdef'
const PASSWORD = 'correct horse battery'

// Set before the app is imported, so nothing reads the real database or secrets.
const tmpDir = mkdtempSync(path.join(tmpdir(), 'talents-auth-'))
Object.assign(process.env, {
  NODE_ENV: 'test',
  DB_PATH: path.join(tmpDir, 'test.db'),
  JWT_SECRET: 'test-secret',
  ADMIN_EMAIL: EMAIL,
  ADMIN_SETUP_CODE: SETUP_CODE,
})

const { app } = await import('../app.js')
const { seedAdmin } = await import('../services/users.service.js')
const { getDb } = await import('../db/database.js')

let server
let baseUrl
let setupCookie
let setupToken

before(async () => {
  seedAdmin()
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

// Every response goes through here, so none can leak the hash unnoticed.
async function call(method, route, { body, cookie } = {}) {
  const headers = {}
  if (body) headers['content-type'] = 'application/json'
  if (cookie) headers.cookie = cookie
  const res = await fetch(baseUrl + route, { method, headers, body: body && JSON.stringify(body) })
  const text = await res.text()
  assert.doesNotMatch(text, /password_hash/)
  return { status: res.status, body: JSON.parse(text), cookies: res.headers.getSetCookie() }
}

// The "name=value" pair of a cookie the response set; clearing one does not count.
const cookiePair = (cookies, name) =>
  cookies.map(c => c.split(';')[0]).find(c => c.startsWith(`${name}=`) && c !== `${name}=`)

test('/me without a cookie returns null data', async () => {
  const res = await call('GET', '/me')
  assert.equal(res.status, 200)
  assert.deepEqual(res.body, { data: null, error: null })
})

test('/set-password without a cookie or body returns 401', async () => {
  const res = await call('POST', '/set-password')
  assert.equal(res.status, 401)
  assert.equal(res.body.error, 'Setup session expired. Sign in again with your setup code.')
})

test('the correct email with a wrong code returns 401', async () => {
  const res = await call('POST', '/login', { body: { email: EMAIL, password: 'f'.repeat(32) } })
  assert.equal(res.status, 401)
  assert.deepEqual(res.body, { data: null, error: 'Invalid credentials' })
  assert.deepEqual(res.cookies, [])
})

test('the correct email and code starts setup without a session', async () => {
  const res = await call('POST', '/login', { body: { email: ` ${EMAIL} `, password: SETUP_CODE } })
  assert.equal(res.status, 200)
  assert.deepEqual(res.body.data, { setup_required: true, user: null })
  assert.equal(cookiePair(res.cookies, 'token'), undefined)

  setupCookie = cookiePair(res.cookies, 'setup_token')
  assert.ok(setupCookie)
  setupToken = setupCookie.slice('setup_token='.length)
  assert.match(res.cookies[0], /Path=\/api\/auth;.*HttpOnly;.*SameSite=Lax/)
})

test('the setup token does not work as a session', async () => {
  const res = await call('GET', '/me', { cookie: `token=${setupToken}` })
  assert.deepEqual(res.body, { data: null, error: null })
})

test('a 9-character password returns 400', async () => {
  const res = await call('POST', '/set-password', { body: { password: 'a'.repeat(9) }, cookie: setupCookie })
  assert.equal(res.status, 400)
  assert.equal(res.body.error, 'Password must be at least 10 characters')
})

test('a valid password returns the user and a working session', async () => {
  const res = await call('POST', '/set-password', { body: { password: PASSWORD }, cookie: setupCookie })
  assert.equal(res.status, 200)
  assert.equal(res.body.data.email, EMAIL)
  assert.equal(res.body.data.role, 'admin')

  const session = cookiePair(res.cookies, 'token')
  assert.ok(session)
  const me = await call('GET', '/me', { cookie: session })
  assert.deepEqual(me.body.data, res.body.data)
})

test('repeating /set-password with the old setup cookie returns 409', async () => {
  const res = await call('POST', '/set-password', { body: { password: 'another password' }, cookie: setupCookie })
  assert.equal(res.status, 409)
  assert.equal(res.body.error, 'Password already set. Sign in instead.')
  assert.ok(res.cookies.some(c => c.startsWith('setup_token=;')))
  assert.equal(cookiePair(res.cookies, 'token'), undefined)
})

test('the setup code no longer works for login', async () => {
  const res = await call('POST', '/login', { body: { email: EMAIL, password: SETUP_CODE } })
  assert.equal(res.status, 401)
  assert.deepEqual(res.body, { data: null, error: 'Invalid credentials' })
})

test('the new password signs in', async () => {
  const res = await call('POST', '/login', { body: { email: EMAIL, password: PASSWORD } })
  assert.equal(res.status, 200)
  assert.equal(res.body.data.setup_required, false)
  assert.equal(res.body.data.user.email, EMAIL)
  assert.ok(cookiePair(res.cookies, 'token'))
})

test('/logout clears both cookies', async () => {
  const res = await call('POST', '/logout')
  assert.deepEqual(res.body, { data: null, error: null })
  assert.ok(res.cookies.some(c => c.startsWith('token=;')))
  assert.ok(res.cookies.some(c => c.startsWith('setup_token=;')))
})
