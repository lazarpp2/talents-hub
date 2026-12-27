import { Router } from 'express'

import {
  closableMonths,
  getClosableMonth,
  validateClosure,
  closeMonth,
  listClosures,
} from '../services/monthClosures.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// No requireAdmin: managers use Invoicing too.
router.use(requireAuth)

router.get('/', (_req, res) => res.json({ data: listClosures(), error: null }))

router.get('/months', (_req, res) => res.json({ data: closableMonths(), error: null }))

// An iGsuite failure is reported per deal in the data, never as a 401, which would sign the user out.
router.get('/months/:month', async (req, res) => {
  const { month } = req.params
  if (!closableMonths().includes(month)) {
    return res.status(400).json({ data: null, error: 'Choose a month' })
  }
  res.set('Cache-Control', 'no-store')
  return res.json({ data: await getClosableMonth(month), error: null })
})

router.post('/', async (req, res) => {
  const { value, error } = validateClosure(req.body)
  if (error) return res.status(400).json({ data: null, error })
  const result = await closeMonth(value)
  if (result.error) return res.status(409).json({ data: null, error: result.error })
  return res.status(201).json({ data: result.value, error: null })
})

export default router
