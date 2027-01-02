import { Router } from 'express'

import { createGroupInvoice, listAccumulated, validateGroupInvoice } from '../services/dealFlow.service.js'
import { accumulateFixFee, invoiceFixFee, listDealFixFees } from '../services/fixFees.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// No requireAdmin: managers use Fix Fees too.
router.use(requireAuth)

const send = (res, { value, error, status }) =>
  error
    ? res.status(status).json({ data: null, error })
    : res.status(201).json({ data: value, error: null })

router.get('/deals', (_req, res) => res.json({ data: listDealFixFees(), error: null }))

// No await in the routes below: see dealFlow.service.js.
router.post('/deals/accumulate', (req, res) => send(res, accumulateFixFee(req.body)))

router.post('/deals/invoices', (req, res) => send(res, invoiceFixFee(req.body)))

router.get('/accumulated', (_req, res) =>
  res.json({ data: listAccumulated('fix_fee'), error: null }),
)

router.post('/accumulated/invoices', (req, res) => {
  const result = validateGroupInvoice('fix_fee', req.body)
  if (result.error) return send(res, result)
  return send(res, { value: createGroupInvoice(result.value) })
})

export default router
