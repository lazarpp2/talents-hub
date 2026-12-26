import jwt from 'jsonwebtoken'

import { getUserById, toPublicUser } from '../services/users.service.js'

// The purpose check is what stops a setup token from working as a session.
function verifyToken(token, purpose) {
  if (!token) return null
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] })
    return payload.purpose === purpose ? payload : null
  } catch {
    return null
  }
}

// Read fresh on every call, so deactivating an account takes effect at once.
export function userFromToken(token, purpose) {
  const payload = verifyToken(token, purpose)
  if (!payload) return null
  const user = getUserById(payload.userId)
  return user?.active ? user : null
}

export function requireAuth(req, res, next) {
  const user = userFromToken(req.cookies?.token, 'session')
  if (!user) {
    return res.status(401).json({ data: null, error: 'Your session has expired. Sign in again.' })
  }
  req.user = toPublicUser(user)
  next()
}

// Goes after requireAuth, which sets req.user.
export function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ data: null, error: 'Only an admin can do this.' })
  }
  next()
}
