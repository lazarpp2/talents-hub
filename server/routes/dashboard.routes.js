import { Router } from 'express'

import { getHighlights } from '../services/dashboard.service.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.use(requireAuth)

router.get('/', (req, res) => res.json({ data: getHighlights(), error: null }))

export default router
