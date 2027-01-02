// Fix Fees of the new flow. Only the new tables count against a Fix Fee: invoices of the old AFF
// Invoicing are ignored, so every Fix Fee starts fully open here. See dealFlow.service.js.
import { getDb } from '../db/database.js'
import {
  addAccumulation,
  createDealInvoice,
  spentCents,
  toDealInvoiceValue,
} from './dealFlow.service.js'
import { buildInvoice, missingBrandFields, ownShare, toCents } from './invoices.service.js'

const SELECT_DEALS = `
  SELECT deals.id, deals.client_id, deals.brand_id, deals.fix_fee, deals.payment_recipient,
         deals.payment_method_id, deals.created_at, clients.username, clients.streamer,
         brands.brand, brands.currency, brands.company_name, brands.company_address, brands.tax_id
  FROM deals
  JOIN clients ON clients.id = deals.client_id
  JOIN brands ON brands.id = deals.brand_id
`

function balanceCents(deal) {
  const { invoiced, accumulated } = spentCents('fix_fee', deal.id)
  return toCents(deal.fix_fee) - invoiced - accumulated
}

export function listDealFixFees() {
  return getDb()
    .prepare(`${SELECT_DEALS} WHERE deals.fix_fee > 0 ORDER BY deals.id DESC`)
    .all()
    .map(deal => {
      const { invoiced, accumulated } = spentCents('fix_fee', deal.id)
      return {
        deal_id: deal.id,
        client_id: deal.client_id,
        username: deal.username,
        streamer: deal.streamer,
        brand_id: deal.brand_id,
        brand: deal.brand,
        currency: deal.currency,
        fix_fee: deal.fix_fee,
        talents_share: ownShare(toCents(deal.fix_fee)),
        receiver: deal.payment_recipient,
        payment_method_id: deal.payment_method_id,
        invoiced: invoiced / 100,
        accumulated: accumulated / 100,
        balance: (toCents(deal.fix_fee) - invoiced - accumulated) / 100,
        missing_brand_fields: missingBrandFields(deal),
        created_at: deal.created_at,
      }
    })
}

// The checks both actions share.
function findDeal(dealId) {
  if (!Number.isSafeInteger(dealId)) return { error: 'Choose a deal', status: 400 }
  const deal = getDb().prepare(`${SELECT_DEALS} WHERE deals.id = ?`).get(dealId)
  if (!deal) return { error: 'Deal not found', status: 404 }
  if (!deal.fix_fee) return { error: 'This deal has no Fix Fee', status: 400 }
  return { deal }
}

// Moves the deal's whole balance to Accumulated Deals. Missing company fields do not block: they
// are needed only to invoice. No await between the balance check and the insert.
export function accumulateFixFee(body) {
  const { deal, error, status } = findDeal(body?.deal_id)
  if (error) return { error, status }
  if (!deal.payment_recipient) {
    return { error: 'Set who receives the payment on the deal first', status: 400 }
  }
  if (!deal.currency) return { error: `Add a currency to ${deal.brand} first.`, status: 400 }
  const cents = balanceCents(deal)
  if (cents <= 0) return { error: 'This deal has no balance to accumulate', status: 400 }

  addAccumulation({
    kind: 'fix_fee',
    deal_id: deal.id,
    closure_id: null,
    brand_id: deal.brand_id,
    client_id: deal.client_id,
    receiver: deal.payment_recipient,
    currency: deal.currency,
    streamer: deal.streamer,
    amount: cents / 100,
    source_created_at: deal.created_at,
  })
  return { value: { deal_id: deal.id } }
}

// No await between the balance check and the insert.
export function invoiceFixFee(body) {
  const input = body ?? {}
  const { deal, error, status } = findDeal(input.deal_id)
  if (error) return { error, status }
  if (deal.payment_recipient && input.receiver !== deal.payment_recipient) {
    return { error: 'The receiver does not match the deal', status: 400 }
  }

  const built = buildInvoice(input, deal, {
    source: 'fix_fee',
    balance: balanceCents(deal) / 100,
    month_closure_id: null,
    month: null,
  })
  if (built.error) return { error: built.error, status: 400 }

  return {
    value: createDealInvoice(
      toDealInvoiceValue(built.value, {
        kind: 'fix_fee',
        grouped: 0,
        deal_id: deal.id,
        closure_id: null,
        brand_id: deal.brand_id,
        client_id: deal.client_id,
      }),
    ),
  }
}
