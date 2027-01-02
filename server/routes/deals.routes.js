import { Router } from 'express'

import {
  listDeals,
  getDealWithToken,
  createDeal,
  updateDeal,
  deleteDeal,
  validateDeal,
} from '../services/deals.service.js'
import { dealHasInvoices, fixFeeInvoiced, toCents } from '../services/invoices.service.js'
import { dealHasClosures } from '../services/monthClosures.service.js'
import { dealUsedInFlow, spentCents } from '../services/dealFlow.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

const notFound = res => res.status(404).json({ data: null, error: 'Deal not found' })
const conflict = (res, error) => res.status(409).json({ data: null, error })

// Why the new values would contradict the deal's invoices or closed months, or null when they do not.
function findConflict(deal, value) {
  const movesDeal = value.client_id !== deal.client_id || value.brand_id !== deal.brand_id
  if (movesDeal && dealHasInvoices(deal.id)) {
    return 'This deal has invoices, so its client and brand cannot be changed.'
  }
  if (movesDeal && dealHasClosures(deal.id)) {
    return 'This deal has closed months, so its client and brand cannot be changed.'
  }
  if (movesDeal && dealUsedInFlow(deal.id)) {
    return 'This deal is used in Revenue or Fix Fees, so its client and brand cannot be changed.'
  }
  // The old flow and the new one each spend the Fix Fee on their own, so the larger is the floor.
  const spent = spentCents('fix_fee', deal.id)
  const floor = Math.max(toCents(fixFeeInvoiced(deal.id)), spent.invoiced + spent.accumulated)
  if (toCents(value.fix_fee ?? 0) < floor) {
    return `Fix Fee cannot be lower than the amount already invoiced (${(floor / 100).toLocaleString('en-US')}).`
  }
  return null
}

router.param('id', (_req, res, next, id) => (/^\d+$/.test(id) ? next() : notFound(res)))

// No query parameters: the browser does the filtering.
router.get('/', (_req, res) => res.json({ data: listDeals(), error: null }))

// The only response that carries api_token, so it must not be cached.
router.get('/:id', (req, res) => {
  const deal = getDealWithToken(Number(req.params.id))
  if (!deal) return notFound(res)
  res.set('Cache-Control', 'no-store')
  return res.json({ data: deal, error: null })
})

router.post('/', (req, res) => {
  const { value, error } = validateDeal(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.status(201).json({ data: createDeal(value), error: null })
})

// A full replacement: an optional field left out is cleared, api_token included.
router.put('/:id', (req, res) => {
  const { value, error } = validateDeal(req.body)
  if (error) return res.status(400).json({ data: null, error })
  const id = Number(req.params.id)
  // Holds api_token: compare against it, never send it.
  const existing = getDealWithToken(id)
  if (!existing) return notFound(res)
  const refused = findConflict(existing, value)
  if (refused) return conflict(res, refused)
  return res.json({ data: updateDeal(id, value), error: null })
})

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id)
  // Checked first: the invoices and month_closures foreign keys would otherwise throw and surface
  // as a 500.
  if (dealHasInvoices(id)) return conflict(res, 'This deal has invoices and cannot be deleted.')
  if (dealHasClosures(id)) return conflict(res, 'This deal has closed months and cannot be deleted.')
  if (dealUsedInFlow(id)) {
    return conflict(res, 'This deal is used in Revenue or Fix Fees and cannot be deleted.')
  }
  if (!deleteDeal(id)) return notFound(res)
  return res.json({ data: { id }, error: null })
})

export default router
