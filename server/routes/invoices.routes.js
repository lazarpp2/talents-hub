import { Router } from 'express'

import {
  listFixFees,
  listTalentsPaymentMethods,
  listInvoices,
  getInvoice,
  validateFixFeeInvoice,
  validateClosureInvoice,
  createInvoice,
  deleteInvoice,
  moveInvoice,
} from '../services/invoices.service.js'
import { invoiceHasOurInvoice } from '../services/ourInvoices.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// No requireAdmin: managers use Invoicing too, including the Talents payment details, which every
// proforma for Talents shows.
router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Invoice not found' })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

router.get('/fix-fees', (_req, res) => res.json({ data: listFixFees(), error: null }))

router.get('/talents-payment-methods', (_req, res) => {
  res.set('Cache-Control', 'no-store')
  return res.json({ data: listTalentsPaymentMethods(), error: null })
})

// No await here: see createInvoice.
router.post('/fix-fees', (req, res) => {
  const { value, error } = validateFixFeeInvoice(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.status(201).json({ data: createInvoice(value), error: null })
})

// No await here: see createInvoice.
router.post('/month-closures', (req, res) => {
  const { value, error } = validateClosureInvoice(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.status(201).json({ data: createInvoice(value), error: null })
})

router.get('/', (_req, res) => res.json({ data: listInvoices(), error: null }))

// Carries the payment details, so it must not be cached.
router.get('/:id', (req, res) => {
  const invoice = getInvoice(Number(req.params.id))
  if (!invoice) return notFound(res)
  res.set('Cache-Control', 'no-store')
  return res.json({ data: invoice, error: null })
})

router.put('/:id/status', (req, res) => {
  const { value, error, status } = moveInvoice(Number(req.params.id), req.body)
  if (error) return res.status(status).json({ data: null, error })
  return res.json({ data: value, error: null })
})

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  // Checked first: the our_invoices foreign key would otherwise throw and surface as a 500.
  if (invoiceHasOurInvoice(id)) {
    const error = 'This invoice is part of Our Invoices and cannot be deleted.'
    return res.status(409).json({ data: null, error })
  }
  const invoice = getInvoice(id)
  if (invoice && invoice.status !== 'generated') {
    const error = 'This invoice has been sent and cannot be deleted. Move it back to Invoices first.'
    return res.status(409).json({ data: null, error })
  }
  if (!deleteInvoice(id)) return notFound(res)
  return res.json({ data: { id }, error: null })
})

export default router
