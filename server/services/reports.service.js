import { listDealsWithToken } from './deals.service.js'
import { fetchOverview, IgsuiteError } from './igsuite.service.js'

const METRICS = [
  'clicks',
  'nrc',
  'ftd',
  'ftd_deposits',
  'deposits',
  'withdrawals',
  'ngr',
  'profit',
]

function isDate(input) {
  if (typeof input !== 'string') return false
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input)
  if (!match) return false
  const [year, month, day] = match.slice(1).map(Number)
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]
}

export function validatePeriod(query) {
  const { start, end } = query ?? {}
  if (!isDate(start) || !isDate(end)) return { error: 'Choose a start and end date' }
  // YYYY-MM-DD strings sort in date order.
  if (start > end) return { error: 'The start date must not be after the end date' }
  return { value: { start, end } }
}

const isConnected = deal => Boolean(deal.base_url && deal.api_token)

// Deals with the same key share one iGsuite account.
// A link that does not parse is kept as it is, so it fails in its own row rather than the request.
const accountKey = ({ base_url, api_token }) =>
  JSON.stringify([URL.canParse(base_url) ? new URL(base_url).origin : base_url, api_token])

const brandKey = name => String(name ?? '').trim().toLowerCase()

// A metric is null only if no row has it.
function addUp(rows) {
  return Object.fromEntries(
    METRICS.map(metric => {
      const numbers = rows.map(row => row.metrics[metric]).filter(number => number !== null)
      return [metric, numbers.length ? numbers.reduce((sum, number) => sum + number, 0) : null]
    }),
  )
}

// An account can promote several brands, so another brand's figures must not be credited to a deal.
function chooseMetrics(deal, rows, sharesAccount) {
  if (rows.length === 0) {
    return { metrics: Object.fromEntries(METRICS.map(metric => [metric, 0])) }
  }
  const matching = rows.filter(row => brandKey(row.brandName) === brandKey(deal.brand))
  if (matching.length) return { metrics: addUp(matching) }
  if (rows.length === 1 && !sharesAccount) return { metrics: rows[0].metrics }
  const names = [...new Set(rows.map(row => String(row.brandName ?? '').trim()))].join(', ')
  return { error: `No iGsuite brand is called "${deal.brand}". This account has: ${names}.` }
}

// One entry for each iGsuite brand of the deal's account, for the "Split per casino" view.
// On a shared account only the deal's own brand counts, so no figure is credited twice.
function listCasinos(deal, rows, sharesAccount) {
  const own = sharesAccount
    ? rows.filter(row => brandKey(row.brandName) === brandKey(deal.brand))
    : rows
  if (rows.length && !own.length) return null

  // A Map keeps the order in which each brand first appears.
  const groups = new Map()
  for (const row of own) {
    const key = brandKey(row.brandName)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return [...groups.values()].map(group => ({
    name: String(group[0].brandName ?? '').trim() || null,
    metrics: addUp(group),
  }))
}

const toRow = (deal, status, { error = null, metrics = null, casinos = null } = {}) => ({
  deal_id: deal.id,
  client_id: deal.client_id,
  brand_id: deal.brand_id,
  username: deal.username,
  streamer: deal.streamer,
  brand: deal.brand,
  status,
  error,
  metrics,
  casinos,
})

export async function getReport({ start, end }) {
  const deals = listDealsWithToken()

  // How many deals use each account, and each account's one call. Both live for this request only.
  const dealCounts = new Map()
  const calls = new Map()
  for (const deal of deals.filter(isConnected)) {
    const key = accountKey(deal)
    dealCounts.set(key, (dealCounts.get(key) ?? 0) + 1)
  }

  async function reportRow(deal) {
    if (!isConnected(deal)) return toRow(deal, 'not_connected')
    try {
      const key = accountKey(deal)
      if (!calls.has(key)) {
        calls.set(
          key,
          fetchOverview({ baseUrl: deal.base_url, token: deal.api_token, start, end }),
        )
      }
      const rows = await calls.get(key)
      const sharesAccount = dealCounts.get(key) > 1
      const result = chooseMetrics(deal, rows, sharesAccount)
      const casinos = listCasinos(deal, rows, sharesAccount)
      return toRow(deal, result.error ? 'error' : 'ok', { ...result, casinos })
    } catch (err) {
      if (err instanceof IgsuiteError) return toRow(deal, 'error', { error: err.message })
      // Never the message or stack: they could contain the token.
      console.error(`Report failed for deal ${deal.id}: ${err.name}`)
      return toRow(deal, 'error', { error: 'Could not load the figures.' })
    }
  }

  return { start, end, rows: await Promise.all(deals.map(reportRow)) }
}
