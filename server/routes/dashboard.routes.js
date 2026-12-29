import { Router } from 'express'

import { getComparison } from '../services/comparison.service.js'
import { getHighlights } from '../services/dashboard.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

router.get('/', (req, res) => res.json({ data: getHighlights(), error: null }))

// An iGsuite failure is listed in a row's left_out, so the status is still 200.
router.get('/comparison', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  res.json({ data: await getComparison(), error: null })
})

export default router
