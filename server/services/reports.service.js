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
// The token is compared as it is sent, without a leading "Bearer ".
const accountKey = ({ base_url, api_token }) =>
  JSON.stringify([
    URL.canParse(base_url) ? new URL(base_url).origin : base_url,
    api_token.trim().replace(/^bearer\s+/i, ''),
  ])

const brandKey = name => String(name ?? '').trim().toLowerCase()

const BRAND_MISSING = 'No iGsuite brand is called'

// The account answered, but has no figures under the deal's brand.
export const isBrandMissing = row =>
  row.status === 'error' && row.error.startsWith(BRAND_MISSING)

// iGsuite listed the deal's brand by name.
export const hasOwnBrand = row =>
  Boolean(row.casinos?.some(casino => brandKey(casino.name) === brandKey(row.brand)))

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
  return { error: `${BRAND_MISSING} "${deal.brand}". This account has: ${names}.` }
}

// One { name, metrics } for each iGsuite brand in the rows.
function groupCasinos(rows) {
  // A Map keeps the order in which each brand first appears.
  const groups = new Map()
  for (const row of rows) {
    const key = brandKey(row.brandName)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  return [...groups.values()].map(group => ({
    name: String(group[0].brandName ?? '').trim() || null,
    metrics: addUp(group),
  }))
}

// The casinos of a deal's account, for the "Split per casino" view.
// On a shared account only the deal's own brand counts, so no figure is credited twice.
function listCasinos(deal, rows, sharesAccount) {
  const own = sharesAccount
    ? rows.filter(row => brandKey(row.brandName) === brandKey(deal.brand))
    : rows
  if (rows.length && !own.length) return null
  return groupCasinos(own)
}

// The casinos of a shared account that match none of its deals' brands, so they are listed once.
function listUnassigned(accountDeals, rows) {
  const brands = new Set(accountDeals.map(deal => brandKey(deal.brand)))
  const casinos = groupCasinos(rows.filter(row => !brands.has(brandKey(row.brandName))))
  const clients = new Map(
    accountDeals.map(({ client_id, username, streamer }) => [
      client_id,
      { client_id, username, streamer },
    ]),
  )
  const lowestId = Math.min(...accountDeals.map(deal => deal.id))
  return casinos.map(({ name, metrics }, index) => ({
    key: `${lowestId}-${index}`,
    clients: [...clients.values()],
    casino: name,
    metrics,
  }))
}

const toRow = (
  deal,
  status,
  { error = null, metrics = null, casinos = null, counted_in = null } = {},
) => ({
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
  counted_in,
})

export async function getReport({ start, end }) {
  const deals = listDealsWithToken()

  // The deals of each account, and each account's one call. Both live for this request only.
  const accounts = new Map()
  const calls = new Map()
  for (const deal of deals.filter(isConnected)) {
    const key = accountKey(deal)
    if (!accounts.has(key)) accounts.set(key, [])
    accounts.get(key).push(deal)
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
      const accountDeals = accounts.get(key)
      const sharesAccount = accountDeals.length > 1
      const result = chooseMetrics(deal, rows, sharesAccount)
      let casinos = listCasinos(deal, rows, sharesAccount)
      let counted_in = null
      if (sharesAccount && casinos?.length) {
        // Deals are newest first, so the last one with this brand has the lowest id and owns it.
        const owner = accountDeals.findLast(other => brandKey(other.brand) === brandKey(deal.brand))
        if (owner.id !== deal.id) {
          casinos = []
          counted_in = { deal_id: owner.id, username: owner.username, streamer: owner.streamer }
        }
      }
      return toRow(deal, result.error ? 'error' : 'ok', { ...result, casinos, counted_in })
    } catch (err) {
      if (err instanceof IgsuiteError) return toRow(deal, 'error', { error: err.message })
      // Never the message or stack: they could contain the token.
      console.error(`Report failed for deal ${deal.id}: ${err.name}`)
      return toRow(deal, 'error', { error: 'Could not load the figures.' })
    }
  }

  const rows = await Promise.all(deals.map(reportRow))

  const unassigned = []
  for (const [key, accountDeals] of accounts) {
    if (accountDeals.length < 2) continue
    // A failed call is already the error of each of its rows.
    const igsRows = await calls.get(key).catch(() => [])
    unassigned.push(...listUnassigned(accountDeals, igsRows))
  }

  return { start, end, rows, unassigned }
}
