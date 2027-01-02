// The Revenue section of the new flow: months closed again into revenue_closures, each invoiced or
// moved to Accumulated Deals. Closures of the old AFF Invoicing are ignored. See dealFlow.service.js.
import { getDb } from '../db/database.js'
import {
  addAccumulation,
  createDealInvoice,
  spentCents,
  toDealInvoiceValue,
} from './dealFlow.service.js'
import { buildInvoice, missingBrandFields, ownShare, toCents } from './invoices.service.js'
import { monthTotals } from './monthClosures.service.js'

// The streamer, brand name and currency are the closed month's own; the company fields are the
// brand's current ones.
const SELECT_CLOSURES = `
  SELECT revenue_closures.*, deals.client_id, deals.brand_id, deals.payment_method_id,
         clients.username, brands.company_name, brands.company_address, brands.tax_id
  FROM revenue_closures
  JOIN deals ON deals.id = revenue_closures.deal_id
  JOIN clients ON clients.id = deals.client_id
  JOIN brands ON brands.id = deals.brand_id
`

const amountCents = closure => toCents(closure.profit) + toCents(closure.correction)

// Who takes the revenue, in the words of an invoice's receiver.
const receiverOf = closure => (closure.revenue_recipient === 'talents' ? 'talents' : 'streamer')

export function listRevenueClosures() {
  const months = monthTotals('revenue_closures').map(item => ({
    ...item,
    talents_share: ownShare(toCents(item.remaining)),
  }))

  const deals = getDb()
    .prepare(`${SELECT_CLOSURES} ORDER BY revenue_closures.id DESC`)
    .all()
    .map(closure => {
      const cents = amountCents(closure)
      const { invoiced, accumulated } = spentCents('revenue', closure.id)
      return {
        id: closure.id,
        deal_id: closure.deal_id,
        client_id: closure.client_id,
        username: closure.username,
        streamer: closure.streamer,
        brand_id: closure.brand_id,
        brand: closure.brand,
        currency: closure.currency,
        month: closure.month,
        amount: cents / 100,
        talents_share: ownShare(cents),
        receiver: receiverOf(closure),
        payment_method_id: closure.payment_method_id,
        invoiced: invoiced / 100,
        accumulated: accumulated / 100,
        balance: (cents - invoiced - accumulated) / 100,
        missing_brand_fields: missingBrandFields(closure),
        created_at: closure.created_at,
      }
    })

  return { months, deals }
}

// The checks both actions share.
function findClosure(closureId) {
  if (!Number.isSafeInteger(closureId)) return { error: 'Choose a closed month', status: 400 }
  const closure = getDb().prepare(`${SELECT_CLOSURES} WHERE revenue_closures.id = ?`).get(closureId)
  if (!closure) return { error: 'Closed month not found', status: 404 }
  return { closure }
}

function balanceCents(closure) {
  const { invoiced, accumulated } = spentCents('revenue', closure.id)
  return amountCents(closure) - invoiced - accumulated
}

// Moves the closed month's whole balance to Accumulated Deals. No await between the balance check
// and the insert.
export function accumulateRevenue(body) {
  const { closure, error, status } = findClosure(body?.closure_id)
  if (error) return { error, status }
  const cents = balanceCents(closure)
  if (cents <= 0) return { error: 'This closed month has no balance to accumulate', status: 400 }

  addAccumulation({
    kind: 'revenue',
    deal_id: closure.deal_id,
    closure_id: closure.id,
    brand_id: closure.brand_id,
    client_id: closure.client_id,
    receiver: receiverOf(closure),
    currency: closure.currency,
    streamer: closure.streamer,
    amount: cents / 100,
    source_created_at: closure.created_at,
  })
  return { value: { closure_id: closure.id } }
}

// The invoice is for the gross amount: Talents' 10% never changes it. No await between the balance
// check and the insert.
export function invoiceRevenue(body) {
  const input = body ?? {}
  const { closure, error, status } = findClosure(input.closure_id)
  if (error) return { error, status }
  if (input.receiver !== receiverOf(closure)) {
    return { error: 'The receiver does not match the deal', status: 400 }
  }
  if (amountCents(closure) <= 0) {
    return { error: 'This closed month has no amount to invoice', status: 400 }
  }

  const built = buildInvoice(input, closure, {
    source: 'revenue',
    balance: balanceCents(closure) / 100,
    month_closure_id: null,
    month: closure.month,
  })
  if (built.error) return { error: built.error, status: 400 }

  return {
    value: createDealInvoice(
      toDealInvoiceValue(built.value, {
        kind: 'revenue',
        grouped: 0,
        deal_id: closure.deal_id,
        closure_id: closure.id,
        brand_id: closure.brand_id,
        client_id: closure.client_id,
      }),
    ),
  }
}
