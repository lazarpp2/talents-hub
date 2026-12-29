import { getDb } from '../db/database.js'
import { toCents } from './invoices.service.js'
import { getReport, hasOwnBrand, isBrandMissing } from './reports.service.js'

const NO_FIGURE = 'iGsuite sent no figure.'

// This month so far, and the same days of last month. In UTC, both ends inclusive.
export function comparisonPeriods(now = new Date()) {
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth()
  const day = now.getUTCDate()
  // Date.UTC carries month -1 back to December of the year before.
  const date = (m, d) => new Date(Date.UTC(year, m, d)).toISOString().slice(0, 10)
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return {
    this_month: { start: date(month, 1), end: date(month, day) },
    last_month: { start: date(month - 1, 1), end: date(month - 1, Math.min(day, lastDay)) },
  }
}

const noActivity = metrics => Object.fromEntries(Object.keys(metrics).map(metric => [metric, 0]))

// A deal is settled for both periods or neither, so a failed call never looks like a drop.
// Gives { metrics: { this_month, last_month } }, { reason } when it is left out, or null when it is
// ignored.
function settle(current, previous, deal, deals) {
  const countedIn = current.counted_in ?? previous.counted_in
  if (countedIn) {
    // Its figures are another deal's. For the same client they are already in that client's total.
    if (deals.get(countedIn.deal_id)?.client_id === deal.client_id) return null
    return { reason: `Counted in the row of ${countedIn.streamer} (${countedIn.username}).` }
  }
  if (current.status === 'ok' && previous.status === 'ok') {
    return { metrics: { this_month: current.metrics, last_month: previous.metrics } }
  }
  // The brand is listed in one period only: it had no activity in the other.
  if (isBrandMissing(current) && previous.status === 'ok' && hasOwnBrand(previous)) {
    return {
      metrics: { this_month: noActivity(previous.metrics), last_month: previous.metrics },
    }
  }
  if (isBrandMissing(previous) && current.status === 'ok' && hasOwnBrand(current)) {
    return { metrics: { this_month: current.metrics, last_month: noActivity(current.metrics) } }
  }
  return { reason: current.error ?? previous.error }
}

// Highest first, with null last.
const highestFirst = (a, b) => (a === null) - (b === null) || b - a

const compareRows = (a, b) =>
  highestFirst(a.this_month, b.this_month) ||
  highestFirst(a.last_month, b.last_month) ||
  a.streamer.localeCompare(b.streamer) ||
  (a.currency === null) - (b.currency === null) ||
  String(a.currency).localeCompare(String(b.currency))

// One row per client, and per brand currency when byCurrency is true.
function compare(settledDeals, metric, byCurrency) {
  const groups = new Map()
  for (const { client_id, username, streamer, brand, currency, metrics, reason } of settledDeals) {
    const rowCurrency = byCurrency ? currency : null
    const key = JSON.stringify([client_id, rowCurrency])
    if (!groups.has(key)) {
      groups.set(key, {
        client_id,
        username,
        streamer,
        currency: rowCurrency,
        added: 0,
        thisCents: 0,
        lastCents: 0,
        left_out: [],
      })
    }
    const group = groups.get(key)
    const current = metrics?.this_month[metric] ?? null
    const previous = metrics?.last_month[metric] ?? null
    if (current === null || previous === null) {
      group.left_out.push({ brand, reason: reason ?? NO_FIGURE })
    } else {
      group.added += 1
      group.thisCents += toCents(current)
      group.lastCents += toCents(previous)
    }
  }

  return [...groups.values()]
    .map(({ added, thisCents, lastCents, left_out, ...row }) => {
      // With nothing added up the figures are unknown, not 0. "|| 0" turns -0 into 0.
      const figure = cents => (added ? cents / 100 || 0 : null)
      return {
        ...row,
        this_month: figure(thisCents),
        last_month: figure(lastCents),
        difference: figure(thisCents - lastCents),
        left_out,
      }
    })
    .sort(compareRows)
}

export async function getComparison(now = new Date()) {
  const periods = comparisonPeriods(now)
  const [current, previous] = await Promise.all([
    getReport(periods.this_month),
    getReport(periods.last_month),
  ])

  // Read after the await, so deal changes made while iGsuite answered are seen.
  const deals = new Map(
    getDb()
      .prepare(
        `SELECT deals.id, deals.client_id, deals.brand_id, brands.currency
         FROM deals JOIN brands ON brands.id = deals.brand_id`,
      )
      .all()
      .map(deal => [deal.id, deal]),
  )
  const previousRows = new Map(previous.rows.map(row => [row.deal_id, row]))

  const settledDeals = []
  let notConnected = 0
  for (const row of current.rows) {
    const deal = deals.get(row.deal_id)
    const before = previousRows.get(row.deal_id)
    if (!deal || !before) continue
    // Moved to another client or brand while iGsuite answered: these figures are not its own.
    const moved = [row, before].some(
      other => other.client_id !== deal.client_id || other.brand_id !== deal.brand_id,
    )
    if (moved) continue
    if (row.status === 'not_connected' || before.status === 'not_connected') {
      notConnected += 1
      continue
    }
    const settled = settle(row, before, deal, deals)
    if (!settled) continue
    const { client_id, username, streamer, brand } = row
    settledDeals.push({
      client_id,
      username,
      streamer,
      brand,
      currency: deal.currency,
      ...settled,
    })
  }

  return {
    ...periods,
    ftd: compare(settledDeals, 'ftd', false),
    deposits: compare(settledDeals, 'deposits', true),
    not_connected: notConnected,
  }
}
