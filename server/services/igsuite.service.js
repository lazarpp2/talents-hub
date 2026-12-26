const OVERVIEW_PATH = '/workspaces/api/reports/overview'
const PER_PAGE = 100
const TIMEOUT_MS = 25000

// Our metric name to iGsuite's field. profit is the commission earned: CPA plus revenue share.
const METRIC_FIELDS = {
  clicks: 'clicks',
  nrc: 'nrc',
  ftd: 'ftd',
  ftd_deposits: 'ftdDeposits',
  deposits: 'deposits',
  withdrawals: 'withdrawals',
  ngr: 'totalNgr',
  profit: 'ttlCost',
}

const BAD_TOKEN = 'iGsuite rejected the API token.'
const NOT_FOUND = 'No iGsuite API was found at the Base URL.'
const BUSY = 'iGsuite is busy. Try again in a minute.'
const TIMED_OUT = 'iGsuite took too long to answer.'
const UNREACHABLE = 'Could not reach iGsuite.'
const UNEXPECTED = 'iGsuite sent an unexpected answer.'

// The message is always a fixed text, so it is safe to show to a user.
export class IgsuiteError extends Error {
  name = 'IgsuiteError'
}

function statusMessage(status) {
  if (status === 401 || status === 403) return BAD_TOKEN
  if (status === 404 || (status >= 300 && status < 400)) return NOT_FOUND
  if (status === 429) return BUSY
  return UNEXPECTED
}

// An absent figure is null, never 0, so it is not shown as a real zero.
function toNumber(input) {
  if (typeof input !== 'number' && typeof input !== 'string') return null
  if (typeof input === 'string' && input.trim() === '') return null
  const number = Number(input)
  return Number.isFinite(number) ? number : null
}

const toReportRow = row => ({
  brandName: row.brandName,
  metrics: Object.fromEntries(
    Object.entries(METRIC_FIELDS).map(([metric, field]) => [metric, toNumber(row[field])]),
  ),
})

export async function fetchOverview({ baseUrl, token, start, end }) {
  const url = new URL(OVERVIEW_PATH, baseUrl)
  // The token must never travel unencrypted.
  if (url.protocol !== 'https:') throw new IgsuiteError('The Base URL must start with https://.')
  url.searchParams.set('start', start)
  url.searchParams.set('end', end)
  url.searchParams.set('perPage', PER_PAGE)

  let response
  let body
  try {
    response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token.trim().replace(/^bearer\s+/i, '')}`,
        Accept: 'application/json',
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!response.ok) throw new IgsuiteError(statusMessage(response.status))
    body = await response.json()
  } catch (err) {
    if (err instanceof IgsuiteError) throw err
    // The original error is never logged, rethrown or attached as `cause`: when a header value is
    // invalid, fetch's own message contains the token.
    if (err?.name === 'TimeoutError') throw new IgsuiteError(TIMED_OUT)
    throw new IgsuiteError(response ? UNEXPECTED : UNREACHABLE)
  }

  const rows = body?.data
  if (!Array.isArray(rows) || !rows.every(row => row !== null && typeof row === 'object')) {
    throw new IgsuiteError(UNEXPECTED)
  }
  if (body.meta?.lastPage > 1) throw new IgsuiteError('iGsuite sent more brands than expected.')
  return rows.map(toReportRow)
}
