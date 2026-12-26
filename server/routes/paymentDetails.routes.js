import { Router } from 'express'

import {
  getPaymentDetails,
  saveCrypto,
  saveBank,
  validateCrypto,
  validateBank,
} from '../services/paymentDetails.service.js'
import { requireAuth, requireAdmin } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth, requireAdmin)

// Wallet and bank details must not be cached.
router.get('/', (_req, res) => {
  res.set('Cache-Control', 'no-store')
  return res.json({ data: getPaymentDetails(), error: null })
})

// Each PUT replaces every field in its own box and leaves the other box alone.
router.put('/crypto', (req, res) => {
  const { value, error } = validateCrypto(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.json({ data: saveCrypto(value), error: null })
})

router.put('/bank', (req, res) => {
  const { value, error } = validateBank(req.body)
  if (error) return res.status(400).json({ data: null, error })
  return res.json({ data: saveBank(value), error: null })
})

export default router
