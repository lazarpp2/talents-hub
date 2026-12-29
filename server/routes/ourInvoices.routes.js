import { Router } from 'express'

import {
  listRevenue,
  getOurInvoice,
  validateOurInvoice,
  createOurInvoice,
  validateAccumulation,
  createAccumulation,
  listAccumulated,
  validateAccumulatedInvoice,
  createAccumulatedInvoice,
  listOurInvoices,
  validateClientInvoice,
  moveOurInvoice,
} from '../services/ourInvoices.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// No requireAdmin: managers use Our Invoices too, like AFF Invoicing.
router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Invoice not found' })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

router.get('/', (_req, res) => res.json({ data: listOurInvoices(), error: null }))

router.get('/revenue', (_req, res) => res.json({ data: listRevenue(), error: null }))

// No await here: see createOurInvoice.
router.post('/', (req, res) => {
  const { value, error, status } = validateOurInvoice(req.body)
  if (error) return res.status(status).json({ data: null, error })
  return res.status(201).json({ data: createOurInvoice(value), error: null })
})

router.get('/accumulated', (_req, res) => res.json({ data: listAccumulated(), error: null }))

// No await here: see createAccumulatedInvoice.
router.post('/accumulated', (req, res) => {
  const { value, brand_id, error, status } = validateAccumulatedInvoice(req.body)
  if (error) return res.status(status).json({ data: null, error })
  return res.status(201).json({ data: createAccumulatedInvoice(value, brand_id), error: null })
})

// No await here: see createAccumulation.
router.post('/accumulate', (req, res) => {
  const { value, error, status } = validateAccumulation(req.body)
  if (error) return res.status(status).json({ data: null, error })
  return res.status(201).json({ data: createAccumulation(value), error: null })
})

// No await here: see createOurInvoice.
router.post('/clients', (req, res) => {
  const { value, error, status } = validateClientInvoice(req.body)
  if (error) return res.status(status).json({ data: null, error })
  return res.status(201).json({ data: createOurInvoice(value), error: null })
})

// Carries the payment details, so it must not be cached.
router.get('/:id', (req, res) => {
  const invoice = getOurInvoice(Number(req.params.id))
  if (!invoice) return notFound(res)
  res.set('Cache-Control', 'no-store')
  return res.json({ data: invoice, error: null })
})

router.put('/:id/status', (req, res) => {
  const { value, error, status } = moveOurInvoice(Number(req.params.id), req.body)
  if (error) return res.status(status).json({ data: null, error })
  return res.json({ data: value, error: null })
})

export default router
