import { Router } from 'express'

import {
  listClients,
  getClient,
  createClient,
  updateClient,
  updateClientStatus,
  deleteClient,
  validateClient,
  validateClientStatus,
  findClientConflict,
} from '../services/clients.service.js'
import { clientHasDeals } from '../services/deals.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Client not found' })
const conflict = (res, error) => res.status(409).json({ data: null, error })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

// No query parameters: the browser does the filtering.
router.get('/', (_req, res) => res.json({ data: listClients(), error: null }))

router.get('/:id', (req, res) => {
  const client = getClient(Number(req.params.id))
  if (!client) return notFound(res)
  return res.json({ data: client, error: null })
})

router.post('/', (req, res) => {
  const { value, error } = validateClient(req.body)
  if (error) return res.status(400).json({ data: null, error })
  const taken = findClientConflict(value)
  if (taken) return conflict(res, taken)
  return res.status(201).json({ data: createClient(value), error: null })
})

// A full replacement: an optional field left out is cleared.
router.put('/:id', (req, res) => {
  const { value, error } = validateClient(req.body)
  if (error) return res.status(400).json({ data: null, error })
  const id = Number(req.params.id)
  if (!getClient(id)) return notFound(res)
  const taken = findClientConflict(value, id)
  if (taken) return conflict(res, taken)
  return res.json({ data: updateClient(id, value), error: null })
})

router.put('/:id/status', (req, res) => {
  const { value, error } = validateClientStatus(req.body)
  if (error) return res.status(400).json({ data: null, error })
  const client = updateClientStatus(Number(req.params.id), value)
  if (!client) return notFound(res)
  return res.json({ data: client, error: null })
})

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  // Checked first: the deals foreign key would otherwise throw and surface as a 500.
  if (clientHasDeals(id)) {
    return conflict(res, 'This client has deals. Delete them first.')
  }
  if (!deleteClient(id)) return notFound(res)
  return res.json({ data: { id }, error: null })
})

export default router
