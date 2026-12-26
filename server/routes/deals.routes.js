import { Router } from 'express'

import {
  listDeals,
  getDealWithToken,
  createDeal,
  updateDeal,
  deleteDeal,
  validateDeal,
} from '../services/deals.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Deal not found' })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

// No query parameters: the browser does the filtering.
router.get('/', (_req, res) => res.json({ data: listDeals(), error: null }))

// The only response that carries api_token, so it must not be cached.
router.get('/:id', (req, res) => {
  const deal = getDealWithToken(Number(req.params.id))
  if (!deal) return notFound(res)
  res.set('Cache-Control', 'no-store')
  return res.json({ data: deal, error: null })
})

router.post('/', (req, res) => {
  const { value, error } = validateDeal(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.status(201).json({ data: createDeal(value), error: null })
})

// A full replacement: an optional field left out is cleared, api_token included.
router.put('/:id', (req, res) => {
  const { value, error } = validateDeal(req.body)
  if (error) return res.status(400).json({ data: null, error })
  const deal = updateDeal(Number(req.params.id), value)
  if (!deal) return notFound(res)
  return res.json({ data: deal, error: null })
})

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  if (!deleteDeal(id)) return notFound(res)
  return res.json({ data: { id }, error: null })
})

export default router
