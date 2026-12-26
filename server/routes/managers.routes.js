import { Router } from 'express'

import {
  listManagers,
  getManager,
  createManager,
  renewInvite,
  deleteManager,
  validateManager,
} from '../services/managers.service.js'
import { findUserByEmail } from '../services/users.service.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth, requireAdmin)

const notFound = res => res.status(404).json({ data: null, error: 'Manager not found' })
const conflict = (res, error) => res.status(409).json({ data: null, error })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

router.get('/', (_req, res) => res.json({ data: listManagers(), error: null }))

router.post('/', (req, res) => {
  const { value, error } = validateManager(req.body)
  if (error) return res.status(400).json({ data: null, error })
  if (findUserByEmail(value.email)) return conflict(res, 'This email already has an account')
  return res.status(201).json({ data: createManager(value), error: null })
})

router.post('/:id/invite', (req, res) => {
  const id = Number(req.params.id)
  const manager = getManager(id)
  if (!manager) return notFound(res)
  if (manager.status === 'active') return conflict(res, 'This manager has already set a password')
  return res.json({ data: renewInvite(id), error: null })
})

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (!deleteManager(id)) return notFound(res)
  return res.json({ data: { id }, error: null })
})

export default router
