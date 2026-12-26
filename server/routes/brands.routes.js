import { Router } from 'express'

import {
  listBrands,
  getBrandWithToken,
  createBrand,
  updateBrand,
  validateBrand,
} from '../services/brands.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Brand not found' })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

// No query parameters: the browser does the filtering.
router.get('/', (_req, res) => res.json({ data: listBrands(), error: null }))

// The only response that carries api_token, so it must not be cached.
router.get('/:id', (req, res) => {
  const brand = getBrandWithToken(Number(req.params.id))
  if (!brand) return notFound(res)
  res.set('Cache-Control', 'no-store')
  return res.json({ data: brand, error: null })
})

router.post('/', (req, res) => {
  const { value, error } = validateBrand(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.status(201).json({ data: createBrand(value), error: null })
})

// A full replacement: an optional field left out is cleared, api_token included.
router.put('/:id', (req, res) => {
  const { value, error } = validateBrand(req.body)
  if (error) return res.status(400).json({ data: null, error })
  const brand = updateBrand(Number(req.params.id), value)
  if (!brand) return notFound(res)
  return res.json({ data: brand, error: null })
})

export default router
