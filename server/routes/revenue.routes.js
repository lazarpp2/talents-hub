import { Router } from 'express'

import { createGroupInvoice, listAccumulated, validateGroupInvoice } from '../services/dealFlow.service.js'
import {
  closableMonths,
  getClosableMonth,
  validateClosure,
  closeMonth,
} from '../services/monthClosures.service.js'
import { accumulateRevenue, invoiceRevenue, listRevenueClosures } from '../services/revenue.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// No requireAdmin: managers use Revenue too.
router.use(requireAuth)

const TABLE = 'revenue_closures'

const send = (res, { value, error, status }) =>
  error
    ? res.status(status).json({ data: null, error })
    : res.status(201).json({ data: value, error: null })

router.get('/month-closures', (_req, res) =>
  res.json({ data: listRevenueClosures(), error: null }),
)

router.get('/month-closures/months', (_req, res) =>
  res.json({ data: closableMonths(), error: null }),
)

// An iGsuite failure is reported per deal in the data, never as a 401, which would sign the user out.
router.get('/month-closures/months/:month', async (req, res) => {
  const { month } = req.params
  if (!closableMonths().includes(month)) {
    return res.status(400).json({ data: null, error: 'Choose a month' })
  }
  res.set('Cache-Control', 'no-store')
  return res.json({ data: await getClosableMonth(month, TABLE), error: null })
})

router.post('/month-closures', async (req, res) => {
  const { value, error } = validateClosure(req.body)
  if (error) return res.status(400).json({ data: null, error })
  const result = await closeMonth(value, TABLE)
  if (result.error) return res.status(409).json({ data: null, error: result.error })
  return res.status(201).json({ data: result.value, error: null })
})

// No await in the routes below: see dealFlow.service.js.
router.post('/month-closures/accumulate', (req, res) => send(res, accumulateRevenue(req.body)))

router.post('/month-closures/invoices', (req, res) => send(res, invoiceRevenue(req.body)))

router.get('/accumulated', (_req, res) =>
  res.json({ data: listAccumulated('revenue'), error: null }),
)

router.post('/accumulated/invoices', (req, res) => {
  const result = validateGroupInvoice('revenue', req.body)
  if (result.error) return send(res, result)
  return send(res, { value: createGroupInvoice(result.value) })
})

export default router
