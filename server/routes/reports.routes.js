import { Router } from 'express'

import { getReport, validatePeriod } from '../services/reports.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

// An iGsuite failure is part of its row, so it never changes the status. A 401 in particular would
// make the client sign out.
router.get('/', async (req, res) => {
  const { value, error } = validatePeriod(req.query)
  if (error) return res.status(400).json({ data: null, error })
  res.set('Cache-Control', 'no-store')
  return res.json({ data: await getReport(value), error: null })
})

export default router
