// One row per casino. A deal without casinos keeps its single row, so its note still shows.
// A deal counted in another deal's row keeps one row, which says where.
export function splitPerCasino(rows) {
  return rows.flatMap(row => {
    if (row.counted_in) return [{ ...row, status: 'counted', casino: null }]
    if (!row.casinos?.length) return [{ ...row, casino: null }]
    return row.casinos.map(casino => (
      { ...row, status: 'ok', error: null, casino: casino.name, metrics: casino.metrics }
    ))
  })
}

// The casinos of a shared account that match no deal's brand, as table rows.
export function unassignedRows(items) {
  return items.map(({ key, clients, casino, metrics }) => ({
    // Prefixed, because a deal row's React key has the same "number-number" form.
    key: `unassigned-${key}`,
    status: 'ok',
    error: null,
    streamer: clients.map(({ streamer, username }) => `${streamer} (${username})`).join(', '),
    brand: null,
    casino,
    metrics,
  }))
}
