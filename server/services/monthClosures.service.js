import { getDb } from '../db/database.js'
import { isAmount } from './deals.service.js'
import { closureInvoiced, missingBrandFields, toCents } from './invoices.service.js'
import { getReport } from './reports.service.js'

const NOT_CONNECTED = 'No API connection: this deal has no Base URL or API token.'

// In the brand's own currency. A deal that made less in a month is ignored in that month.
const MIN_PROFIT = 10

// The 12 completed calendar months before today's, in UTC, newest first.
export function closableMonths(today = new Date()) {
  const year = today.getUTCFullYear()
  const month = today.getUTCMonth()
  return Array.from({ length: 12 }, (_, index) =>
    new Date(Date.UTC(year, month - index - 1, 1)).toISOString().slice(0, 7),
  )
}

function monthPeriod(month) {
  const [year, number] = month.split('-').map(Number)
  // Day 0 of the next month is the last day of this one.
  const end = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10)
  return { start: `${month}-01`, end }
}

// The old flow's table and the new Revenue section's. A table name goes into SQL as text, so no
// other is allowed.
const TABLES = ['month_closures', 'revenue_closures']

function checkTable(table) {
  if (!TABLES.includes(table)) throw new Error(`Unknown closures table: ${table}`)
  return table
}

const findClosure = (dealId, month, table) =>
  getDb()
    .prepare(`SELECT streamer, brand FROM ${checkTable(table)} WHERE deal_id = ? AND month = ?`)
    .get(dealId, month)

export async function getClosableMonth(month, table = 'month_closures') {
  checkTable(table)
  const report = await getReport(monthPeriod(month))

  // Read after the await, so closures and deal changes made while iGsuite answered are seen.
  const closed = new Set(
    getDb()
      .prepare(`SELECT deal_id FROM ${table} WHERE month = ?`)
      .all(month)
      .map(closure => closure.deal_id),
  )
  const deals = new Map(
    getDb()
      .prepare(
        `SELECT deals.id, deals.client_id, deals.brand_id, brands.currency
         FROM deals JOIN brands ON brands.id = deals.brand_id`,
      )
      .all()
      .map(deal => [deal.id, deal]),
  )

  const rows = []
  const unavailable = []
  const ignored = []
  for (const row of report.rows) {
    const { deal_id, username, streamer, brand, counted_in } = row
    const deal = deals.get(deal_id)
    if (closed.has(deal_id) || !deal) continue
    // Moved to another client or brand while iGsuite answered: these figures are not its own.
    if (deal.client_id !== row.client_id || deal.brand_id !== row.brand_id) continue
    // "|| 0" turns -0 into 0. Metrics are null on a row that could not be read.
    const figure = row.metrics?.profit ?? null
    const profit = figure === null ? null : toCents(figure) / 100 || 0
    const skip = (status, reason) =>
      unavailable.push({ deal_id, username, streamer, brand, status, reason })

    // counted_in is tested before status: such a row is 'ok' and repeats another deal's figures.
    if (profit !== null && profit < MIN_PROFIT) {
      ignored.push({ deal_id, username, streamer, brand })
    } else if (counted_in) {
      skip('counted', `Counted in the row of ${counted_in.streamer} (${counted_in.username}).`)
    } else if (row.status === 'not_connected') {
      skip(row.status, NOT_CONNECTED)
    } else if (row.status === 'error') {
      skip(row.status, row.error)
    } else if (profit === null) {
      skip('error', 'iGsuite sent no profit figure.')
    } else {
      rows.push({ deal_id, username, streamer, brand, currency: deal.currency, profit })
    }
  }

  return { month, open: rows.length > 0, rows, ignored, unavailable, closed_count: closed.size }
}

// Stops at the first problem.
export function validateClosure(body) {
  const { month, rows } = body ?? {}
  if (!closableMonths().includes(month)) return { error: 'Choose a month' }
  if (!Array.isArray(rows) || rows.length === 0) return { error: 'Choose at least one streamer' }

  const value = []
  const seen = new Set()
  for (const item of rows) {
    const dealId = item?.deal_id
    if (typeof item !== 'object' || !Number.isSafeInteger(dealId) || seen.has(dealId)) {
      return { error: 'Choose valid deals' }
    }
    seen.add(dealId)
    if (!Number.isFinite(item.profit)) return { error: 'Choose valid deals' }
    const correction = item.correction ?? 0
    // The type first: Math.abs converts strings.
    if (typeof correction !== 'number' || !isAmount(Math.abs(correction))) {
      return { error: 'Correction must be a number with up to 2 decimals' }
    }
    value.push({ deal_id: dealId, profit: item.profit, correction: correction || 0 })
  }

  return { value: { month, rows: value } }
}

// Takes the value validateClosure returned, never a raw request body.
export async function closeMonth({ month, rows }, table = 'month_closures') {
  // Profits always come from iGsuite, never from the browser.
  const current = await getClosableMonth(month, table)
  const available = new Map(current.rows.map(row => [row.deal_id, row]))
  const unavailable = new Map(current.unavailable.map(row => [row.deal_id, row]))
  const ignored = new Map(current.ignored.map(row => [row.deal_id, row]))

  // No await from here to the end of the insert: the checks and the insert then run without
  // another request in between, so a deal cannot be closed by both.
  const inserts = []
  for (const { deal_id, profit, correction } of rows) {
    const closure = findClosure(deal_id, month, table)
    if (closure) {
      return { error: `${closure.streamer} · ${closure.brand} is already closed for this month.` }
    }
    const skipped = unavailable.get(deal_id)
    if (skipped) return { error: `${skipped.streamer} · ${skipped.brand}: ${skipped.reason}` }
    const small = ignored.get(deal_id)
    if (small) {
      return {
        error: `The profit of ${small.streamer} · ${small.brand} is under ${MIN_PROFIT}, so it cannot be closed.`,
      }
    }
    const row = available.get(deal_id)
    if (!row) return { error: 'Deal not found' }
    if (!row.currency) return { error: `Add a currency to ${row.brand} first.` }
    if (toCents(row.profit) !== toCents(profit)) {
      return {
        error: `The profit of ${row.streamer} · ${row.brand} has changed. Check the months again.`,
      }
    }
    inserts.push({
      deal_id,
      month,
      streamer: row.streamer,
      brand: row.brand,
      currency: row.currency,
      profit: row.profit,
      correction,
    })
  }

  const insert = getDb().prepare(
    `INSERT INTO ${table} (
       deal_id, month, streamer, brand, currency, profit, correction, revenue_recipient
     ) VALUES (
       @deal_id, @month, @streamer, @brand, @currency, @profit, @correction,
       (SELECT revenue_recipient FROM deals WHERE id = @deal_id)
     )`,
  )
  getDb().transaction(() => inserts.forEach(values => insert.run(values)))()

  return { value: { month, closed: inserts.length } }
}

// Added up in whole cents. A month has one item per currency: they cannot be added together.
// Totals every closure, whoever takes the revenue.
export function monthTotals(table) {
  return getDb()
    .prepare(
      `SELECT month, currency,
              SUM(CAST(ROUND(profit * 100) AS INTEGER)) AS profit_cents,
              SUM(CAST(ROUND(correction * 100) AS INTEGER)) AS correction_cents
       FROM ${checkTable(table)}
       GROUP BY month, currency
       ORDER BY month DESC, currency`,
    )
    .all()
    .map(({ month, currency, profit_cents, correction_cents }) => ({
      month,
      currency,
      profit: profit_cents / 100,
      corrections: correction_cents / 100,
      remaining: (profit_cents + correction_cents) / 100,
    }))
}

// for_invoice has only the closures whose revenue the client takes.
export function listClosures() {
  const months = monthTotals('month_closures')

  const for_invoice = getDb()
    .prepare(
      `SELECT month_closures.*, deals.client_id, deals.payment_recipient, deals.payment_method_id,
              brands.company_name, brands.company_address, brands.tax_id
       FROM month_closures
       JOIN deals ON deals.id = month_closures.deal_id
       JOIN brands ON brands.id = deals.brand_id
       WHERE month_closures.revenue_recipient = 'client'
       ORDER BY month_closures.id DESC`,
    )
    .all()
    .map(row => {
      const cents = toCents(row.profit) + toCents(row.correction)
      const invoiced = closureInvoiced(row.id)
      return {
        id: row.id,
        deal_id: row.deal_id,
        client_id: row.client_id,
        streamer: row.streamer,
        brand: row.brand,
        month: row.month,
        amount: cents / 100,
        invoiced,
        balance: (cents - toCents(invoiced)) / 100,
        currency: row.currency,
        payment_recipient: row.payment_recipient,
        payment_method_id: row.payment_method_id,
        // row.currency is the closure's, which is the one its invoice uses.
        missing_brand_fields: missingBrandFields(row),
        created_at: row.created_at,
      }
    })

  return { months, for_invoice }
}

export function dealHasClosures(dealId) {
  return Boolean(getDb().prepare('SELECT 1 FROM month_closures WHERE deal_id = ?').get(dealId))
}
