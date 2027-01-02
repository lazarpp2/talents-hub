import { Router } from 'express'

import { deleteDealInvoice, getDealInvoice, listDealInvoices } from '../services/dealFlow.service.js'
import { changeInvoiceStatus } from '../services/invoiceStatus.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

// No requireAdmin: managers use Payments too.
router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Invoice not found' })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

router.get('/', (_req, res) => res.json({ data: listDealInvoices(), error: null }))

// Carries the payment details, so it must not be cached.
router.get('/:id', (req, res) => {
  const invoice = getDealInvoice(Number(req.params.id))
  if (!invoice) return notFound(res)
  res.set('Cache-Control', 'no-store')
  return res.json({ data: invoice, error: null })
})

const send = (res, id, { error, status }) =>
  error
    ? res.status(status).json({ data: null, error })
    : res.json({ data: { id }, error: null })

router.put('/:id/status', (req, res) => {
  const id = Number(req.params.id)
  return send(res, id, changeInvoiceStatus('deal_invoices', id, req.body))
})

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  return send(res, id, deleteDealInvoice(id))
})

export default router
