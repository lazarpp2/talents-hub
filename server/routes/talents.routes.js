import { Router } from 'express'

import {
  createTalentsInvoice,
  getTalentsInvoice,
  listBrandBalances,
  listClientBalances,
  listTalentsInvoices,
  moveTalentsInvoice,
  validateTalentsInvoice,
} from '../services/talents.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// No requireAdmin: managers use Talents $$$ too.
router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Invoice not found' })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

router.get('/balance/clients', (_req, res) => res.json({ data: listClientBalances(), error: null }))

router.get('/balance/brands', (_req, res) => res.json({ data: listBrandBalances(), error: null }))

router.get('/invoices', (_req, res) => res.json({ data: listTalentsInvoices(), error: null }))

// Carries the payment details, so it must not be cached.
router.get('/invoices/:id', (req, res) => {
  const invoice = getTalentsInvoice(Number(req.params.id))
  if (!invoice) return notFound(res)
  res.set('Cache-Control', 'no-store')
  return res.json({ data: invoice, error: null })
})

router.post('/invoices', (req, res) => {
  const { value, error, status } = validateTalentsInvoice(req.body)
  if (error) return res.status(status).json({ data: null, error })
  return res.status(201).json({ data: createTalentsInvoice(value), error: null })
})

router.put('/invoices/:id/status', (req, res) => {
  const id = Number(req.params.id)
  const { error, status } = moveTalentsInvoice(id, req.body)
  if (error) return res.status(status).json({ data: null, error })
  return res.json({ data: { id }, error: null })
})

export default router
