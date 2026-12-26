import { afterEach, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchOverview, IgsuiteError } from '../services/igsuite.service.js'

const ARGS = {
  baseUrl: 'https://aff.example.com/some/path/',
  token: 'abc',
  start: '2026-12-01',
  end: '2026-12-26',
}

const ROW = {
  brandName: 'BrandCool',
  activeCustomers: 142,
  clicks: 4910,
  uniqueClicks: 4732,
  ftd: 38,
  ftdAmount: 11400,
  ftdDeposits: 41,
  deposits: 612,
  withdrawals: 287,
  qualifiedFtds: 27,
  totalNgr: 14310,
  nrc: 11,
  cpaAmount: 4080,
  totalRsCost: 715,
  ttlCost: 4795,
}

const UNEXPECTED = 'iGsuite sent an unexpected answer.'

const realFetch = globalThis.fetch
let calls

// Every test starts with a stub that fails, so none can reach the network.
function stubFetch(answer) {
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options })
    return answer()
  }
}

const json = (body, status = 200) => () => new Response(JSON.stringify(body), { status })

const fails = message => err => err instanceof IgsuiteError && err.message === message

beforeEach(() => {
  calls = []
  stubFetch(() => {
    throw new Error('no answer was set up')
  })
})

afterEach(() => {
  globalThis.fetch = realFetch
})

test('sends one request to the origin of the base URL with the query and headers', async () => {
  stubFetch(json({ data: [] }))

  assert.deepEqual(await fetchOverview(ARGS), [])

  assert.equal(calls.length, 1)
  const [{ url, options }] = calls
  assert.equal(
    String(url),
    'https://aff.example.com/workspaces/api/reports/overview?start=2026-12-01&end=2026-12-26&perPage=100',
  )
  assert.deepEqual(options.headers, { Authorization: 'Bearer abc', Accept: 'application/json' })
  assert.equal(options.redirect, 'manual')
  assert.ok(options.signal instanceof AbortSignal)
})

test('sends Bearer once when the token was saved with it', async () => {
  stubFetch(json({ data: [] }))

  for (const token of ['Bearer abc', '  bEaReR abc  ']) {
    await fetchOverview({ ...ARGS, token })
  }

  assert.deepEqual(
    calls.map(call => call.options.headers.Authorization),
    ['Bearer abc', 'Bearer abc'],
  )
})

test('maps the iGsuite fields to metrics', async () => {
  stubFetch(json({ data: [ROW], meta: { total: 1, lastPage: 1 } }))

  assert.deepEqual(await fetchOverview(ARGS), [
    {
      brandName: 'BrandCool',
      metrics: {
        clicks: 4910,
        nrc: 11,
        ftd: 38,
        ftd_deposits: 41,
        deposits: 612,
        withdrawals: 287,
        ngr: 14310,
        profit: 4795,
      },
    },
  ])
})

test('gives null for a missing or non-numeric figure and keeps 0', async () => {
  const row = {
    brandName: 'BrandCool',
    clicks: 0,
    nrc: '0',
    ftd: '12.5',
    ftdDeposits: null,
    deposits: '',
    withdrawals: 'n/a',
    totalNgr: '-3',
  }
  stubFetch(json({ data: [row] }))

  const [{ metrics }] = await fetchOverview(ARGS)

  assert.deepEqual(metrics, {
    clicks: 0,
    nrc: 0,
    ftd: 12.5,
    ftd_deposits: null,
    deposits: null,
    withdrawals: null,
    ngr: -3,
    profit: null,
  })
})

test('refuses an http base URL without sending anything', async () => {
  await assert.rejects(
    fetchOverview({ ...ARGS, baseUrl: 'http://aff.example.com/' }),
    fails('The Base URL must start with https://.'),
  )
  assert.equal(calls.length, 0)
})

test('turns each bad status into its message', async () => {
  for (const [status, message] of [
    [401, 'iGsuite rejected the API token.'],
    [403, 'iGsuite rejected the API token.'],
    [404, 'No iGsuite API was found at the Base URL.'],
    [301, 'No iGsuite API was found at the Base URL.'],
    [302, 'No iGsuite API was found at the Base URL.'],
    [429, 'iGsuite is busy. Try again in a minute.'],
    [422, UNEXPECTED],
    [500, UNEXPECTED],
  ]) {
    stubFetch(json({ data: [] }, status))
    await assert.rejects(fetchOverview(ARGS), fails(message), `status ${status}`)
  }
})

test('refuses an answer it cannot read', async () => {
  for (const answer of [
    () => new Response('<html></html>'),
    json(null),
    json({}),
    json({ data: {} }),
    json({ data: [null] }),
  ]) {
    stubFetch(answer)
    await assert.rejects(fetchOverview(ARGS), fails(UNEXPECTED))
  }
})

test('refuses more than one page of brands', async () => {
  stubFetch(json({ data: [ROW], meta: { lastPage: 2 } }))

  await assert.rejects(fetchOverview(ARGS), fails('iGsuite sent more brands than expected.'))
})

test('reports a timeout from the request or from reading the body', async () => {
  const timeout = () => {
    throw new DOMException('The operation timed out.', 'TimeoutError')
  }

  for (const answer of [timeout, () => ({ ok: true, status: 200, json: async () => timeout() })]) {
    stubFetch(answer)
    await assert.rejects(fetchOverview(ARGS), fails('iGsuite took too long to answer.'))
  }
})

test('does not leak the token from an error thrown by fetch', async () => {
  const token = 'secret-token-123'
  stubFetch(() => {
    throw new TypeError(`Headers.append: "Bearer ${token}" is an invalid header value.`)
  })

  await assert.rejects(fetchOverview({ ...ARGS, token }), err => {
    assert.ok(fails('Could not reach iGsuite.')(err))
    assert.equal(err.cause, undefined)
    assert.ok(!err.message.includes(token))
    assert.ok(!err.stack.includes(token))
    return true
  })
})
