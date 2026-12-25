import { Router } from 'express'

import { listClients, createClient, validateClient } from '../services/clients.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

// No query parameters: the browser does the filtering.
router.get('/', (_req, res) => res.json({ data: listClients(), error: null }))

router.post('/', (req, res) => {
  const { value, error } = validateClient(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.status(201).json({ data: createClient(value), error: null })
})

export default router
