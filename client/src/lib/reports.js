// One row per casino. A deal without casinos keeps its single row, so its note still shows.
export function splitPerCasino(rows) {
  return rows.flatMap(row => {
    if (!row.casinos?.length) return [{ ...row, casino: null }]
    return row.casinos.map(casino => (
      { ...row, status: 'ok', error: null, casino: casino.name, metrics: casino.metrics }
    ))
  })
}
