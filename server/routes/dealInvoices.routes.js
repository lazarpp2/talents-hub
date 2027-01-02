import { Router } from 'express'

import { getDealInvoice } from '../services/dealFlow.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Invoice not found' })

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

// Carries the payment details, so it must not be cached.
router.get('/:id', (req, res) => {
  const invoice = getDealInvoice(Number(req.params.id))
  if (!invoice) return notFound(res)
  res.set('Cache-Control', 'no-store')
  return res.json({ data: invoice, error: null })
})

export default router
