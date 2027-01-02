import { fileURLToPath } from 'node:url'
import express from 'express'
import cookieParser from 'cookie-parser'
import authRoutes from './routes/auth.routes.js'
import clientsRoutes from './routes/clients.routes.js'
import brandsRoutes from './routes/brands.routes.js'
import dealsRoutes from './routes/deals.routes.js'
import reportsRoutes from './routes/reports.routes.js'
import dashboardRoutes from './routes/dashboard.routes.js'
import invoicesRoutes from './routes/invoices.routes.js'
import ourInvoicesRoutes from './routes/ourInvoices.routes.js'
import monthClosuresRoutes from './routes/monthClosures.routes.js'
import fixFeesRoutes from './routes/fixFees.routes.js'
import revenueRoutes from './routes/revenue.routes.js'
import dealInvoicesRoutes from './routes/dealInvoices.routes.js'
import talentsRoutes from './routes/talents.routes.js'
import managersRoutes from './routes/managers.routes.js'
import affPlatformsRoutes from './routes/affPlatforms.routes.js'
import paymentDetailsRoutes from './routes/paymentDetails.routes.js'
import clientPaymentMethodsRoutes from './routes/clientPaymentMethods.routes.js'

const distDir = fileURLToPath(new URL('../dist', import.meta.url))

export const app = express()

// nginx is the single proxy hop. Keep the literal 1: `true` would trust any
// X-Forwarded-For chain a client sends.
app.set('trust proxy', 1)

app.use(express.json())
app.use(cookieParser())

// Public: the deploy curls this without auth.
app.get('/api/health', (_req, res) => res.json({ data: { ok: true }, error: null }))

app.use('/api/auth', authRoutes)
app.use('/api/clients/:clientId/payment-methods', clientPaymentMethodsRoutes)
app.use('/api/clients', clientsRoutes)
app.use('/api/brands', brandsRoutes)
app.use('/api/deals', dealsRoutes)
app.use('/api/reports', reportsRoutes)
app.use('/api/dashboard', dashboardRoutes)
app.use('/api/invoices', invoicesRoutes)
app.use('/api/our-invoices', ourInvoicesRoutes)
app.use('/api/month-closures', monthClosuresRoutes)
app.use('/api/fix-fees', fixFeesRoutes)
app.use('/api/revenue', revenueRoutes)
app.use('/api/deal-invoices', dealInvoicesRoutes)
app.use('/api/talents', talentsRoutes)
app.use('/api/managers', managersRoutes)
app.use('/api/aff-platforms', affPlatformsRoutes)
app.use('/api/payment-details', paymentDetailsRoutes)

app.use('/api', (_req, res) => res.status(404).json({ data: null, error: 'Not found' }))

// Static and SPA fallback last, so they never shadow an /api route.
app.use(express.static(distDir))
app.use((_req, res) => res.sendFile('index.html', { root: distDir }))

app.use((err, _req, res, _next) => {
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ data: null, error: 'Bad request' })
  }
  console.error(err.stack)
  res.status(500).json({ data: null, error: 'Internal server error' })
})
