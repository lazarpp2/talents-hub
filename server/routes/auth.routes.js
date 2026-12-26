import { Router } from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'
import { rateLimit } from 'express-rate-limit'

import {
  findUserByEmail,
  getUserById,
  toPublicUser,
  isValidSetupCode,
  setInitialPassword,
  DUMMY_HASH,
} from '../services/users.service.js'
import { findInvitedUser } from '../services/managers.service.js'
import { userFromToken } from '../middleware/auth.js'

const router = Router()

const SESSION_TTL_SECONDS = 24 * 60 * 60
const SETUP_TTL_SECONDS = 15 * 60
const MIN_PASSWORD_LENGTH = 10
const MAX_PASSWORD_BYTES = 72 // bcrypt ignores anything past this

// Built per call so NODE_ENV is read at request time. clearCookie needs the same
// options as res.cookie, minus maxAge.
const cookieOptions = path => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path,
})

const signToken = (userId, purpose, ttlSeconds) =>
  jwt.sign({ userId, purpose }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: ttlSeconds })

function setSessionCookie(res, userId) {
  res.cookie('token', signToken(userId, 'session', SESSION_TTL_SECONDS), {
    ...cookieOptions('/'),
    maxAge: SESSION_TTL_SECONDS * 1000,
  })
}

function setSetupCookie(res, userId) {
  res.cookie('setup_token', signToken(userId, 'setup', SETUP_TTL_SECONDS), {
    ...cookieOptions('/api/auth'),
    maxAge: SETUP_TTL_SECONDS * 1000,
  })
}

const clearSetupCookie = res => res.clearCookie('setup_token', cookieOptions('/api/auth'))

// Called once per route: each endpoint keeps its own counter.
const createLimiter = () =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    // An object, because the client always parses JSON.
    message: { data: null, error: 'Too many attempts. Try again in 15 minutes.' },
  })

router.post('/login', createLimiter(), async (req, res) => {
  const { email, password } = req.body ?? {}
  if (!email || !password || typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ data: null, error: 'Email and password required' })
  }

  // One answer for every failure, so the response never reveals which addresses
  // have accounts here or which of them are switched off or not yet set up.
  const invalid = () => res.status(401).json({ data: null, error: 'Invalid credentials' })

  const user = findUserByEmail(email.trim())

  // No password yet: only the setup code gets further, and only as far as
  // choosing a password.
  if (user?.active && user.password_hash === null && isValidSetupCode(user, password)) {
    setSetupCookie(res, user.id)
    return res.json({ data: { setup_required: true, user: null }, error: null })
  }

  // Every other case pays for one bcrypt comparison, so timing does not reveal
  // whether the account exists. bcrypt.compare must never see a NULL hash.
  const hash = user?.active ? user.password_hash : null
  const matches = await bcrypt.compare(password, hash ?? DUMMY_HASH)
  if (!hash || !matches) return invalid()

  setSessionCookie(res, user.id)
  return res.json({ data: { setup_required: false, user: toPublicUser(user) }, error: null })
})

// Checks an invite link and lets its manager on to set-password. It starts no session and does
// not use up the invite: saving the password does that. Never log the token.
router.post('/invite', createLimiter(), (req, res) => {
  const { token, email } = req.body ?? {}
  if (typeof token !== 'string' || typeof email !== 'string' || !token.trim() || !email.trim()) {
    return res.status(400).json({ data: null, error: 'Enter your email' })
  }

  // One answer for every failure, so it does not reveal which part was wrong.
  const user = findInvitedUser(token, email)
  if (!user) {
    return res.status(401).json({
      data: null,
      error: 'This link does not match that email, or it has expired. Ask your admin for a new link.',
    })
  }

  setSetupCookie(res, user.id)
  return res.json({ data: { name: user.name }, error: null })
})

router.post('/set-password', createLimiter(), async (req, res) => {
  // First, before the body is looked at: the deploy smoke test calls this with none.
  const user = userFromToken(req.cookies?.setup_token, 'setup')
  if (!user) {
    return res.status(401).json({ data: null, error: 'Your setup session has expired. Start again.' })
  }

  const { password, invite_token } = req.body ?? {}

  // The setup cookie names only a user, and every tab shares it. A manager must also send the
  // invite being redeemed: it stops matching once the link is replaced, or when another tab
  // has put a different user in the cookie.
  const expired = () =>
    res.status(401).json({ data: null, error: 'Your setup session has expired. Start again.' })
  if (user.password_hash === null && (user.role === 'manager' || invite_token !== undefined)) {
    const invited = typeof invite_token === 'string' && findInvitedUser(invite_token, user.email)
    if (!invited || invited.id !== user.id) return expired()
  }

  const reject = error => res.status(400).json({ data: null, error })

  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    return reject(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
  }
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) return reject('Password is too long')
  if (isValidSetupCode(user, password)) return reject('Choose a password different from the setup code')

  if (!(await setInitialPassword(user.id, password, user.invite_token_hash))) {
    // Still no password: the link was replaced while this one was being hashed.
    if (getUserById(user.id)?.password_hash === null) return expired()
    clearSetupCookie(res)
    return res.status(409).json({ data: null, error: 'Password already set. Sign in instead.' })
  }

  clearSetupCookie(res)
  setSessionCookie(res, user.id)
  return res.json({ data: toPublicUser(user), error: null })
})

// The client asks on every page load, so no session is a normal answer, not an error.
router.get('/me', (req, res) => {
  const user = userFromToken(req.cookies?.token, 'session')
  return res.json({ data: toPublicUser(user), error: null })
})

router.post('/logout', (_req, res) => {
  res.clearCookie('token', cookieOptions('/'))
  clearSetupCookie(res)
  return res.json({ data: null, error: null })
})

export default router
