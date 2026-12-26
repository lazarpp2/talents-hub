import { Router } from 'express'

import {
  listAffPlatforms,
  createAffPlatform,
  validateAffPlatform,
} from '../services/affPlatforms.service.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth, requireAdmin)

router.get('/', (_req, res) => res.json({ data: listAffPlatforms(), error: null }))

router.post('/', (req, res) => {
  const { value, error } = validateAffPlatform(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.status(201).json({ data: createAffPlatform(value), error: null })
})

export default router
