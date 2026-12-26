import { Router } from 'express'

import {
  listPaymentMethods,
  getPaymentMethod,
  createPaymentMethod,
  updatePaymentMethod,
  deletePaymentMethod,
  validatePaymentMethod,
} from '../services/clientPaymentMethods.service.js'
import { getClient } from '../services/clients.service.js'
import { requireAuth } from '../middleware/auth.js'

// mergeParams: :clientId is part of the mount path in app.js.
const router = Router({ mergeParams: true })

// No requireAdmin: managers work with clients, as in clients.routes.js.
router.use(requireAuth)

router.use((req, res, next) => {
  const { clientId } = req.params
  if (!/^\d+$/.test(clientId) || !getClient(Number(clientId))) {
    return res.status(404).json({ data: null, error: 'Client not found' })
  }
  return next()
})

const notFound = res => res.status(404).json({ data: null, error: 'Payment method not found' })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

// These are how a client is paid: never log them or put them in an error.
router.get('/', (req, res) => {
  res.set('Cache-Control', 'no-store')
  return res.json({ data: listPaymentMethods(Number(req.params.clientId)), error: null })
})

router.post('/', (req, res) => {
  const type = req.body?.type
  const { value, error } = validatePaymentMethod(type, req.body)
  if (error) return res.status(400).json({ data: null, error })
  const method = createPaymentMethod(Number(req.params.clientId), type, value)
  return res.status(201).json({ data: method, error: null })
})

// A full replacement. The stored type is used: a type in the body is ignored.
router.put('/:id', (req, res) => {
  const clientId = Number(req.params.clientId)
  const id = Number(req.params.id)
  const existing = getPaymentMethod(clientId, id)
  if (!existing) return notFound(res)
  const { value, error } = validatePaymentMethod(existing.type, req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.json({ data: updatePaymentMethod(clientId, id, value), error: null })
})

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (!deletePaymentMethod(Number(req.params.clientId), id)) return notFound(res)
  return res.json({ data: { id }, error: null })
})

export default router
