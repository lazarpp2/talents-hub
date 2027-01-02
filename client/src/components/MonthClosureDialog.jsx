import { useEffect, useRef, useState } from 'react'
import { request } from '../lib/api.js'
import { formatMoney } from '../lib/invoices.js'
import { formatMonth } from '../lib/periods.js'
import styles from './MonthClosureDialog.module.css'
import tableStyles from './InvoicingTable.module.css'

const STEPS = ['Choose period', 'Close streamers']

const dealName = deal => `${deal.streamer} · ${deal.brand ?? '—'}`

// The ticked rows added up once per currency, in whole cents.
function totalsByCurrency(rows, corrections) {
  const totals = new Map()
  for (const row of rows) {
    const total = totals.get(row.currency) ?? { profit: 0, corrections: 0 }
    total.profit += Math.round(row.profit * 100)
    total.corrections += Math.round(Number(corrections[row.deal_id] || 0) * 100)
    totals.set(row.currency, total)
  }
  return [...totals]
}

// Closes a month for the ticked deals in two steps. The parent mounts this only while it is open.
// basePath is the API of the section whose months are closed.
export default function MonthClosureDialog({ onClose, onSaved, basePath = '/api/month-closures' }) {
  const dialogRef = useRef(null)
  // The last 12 completed months, or null until loaded.
  const [months, setMonths] = useState(null)
  // By month: { data } or { error }. A month without an entry is still loading.
  const [results, setResults] = useState({})
  const [listError, setListError] = useState('')
  const [attempt, setAttempt] = useState(0)
  // The chosen month, or null on step 1.
  const [month, setMonth] = useState(null)
  // Both by deal id.
  const [corrections, setCorrections] = useState({})
  const [ticked, setTicked] = useState({})
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const step = month === null ? 1 : 2

  // No close() in a cleanup: see NewDealDialog.
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    let ignore = false
    async function load() {
      let list
      try {
        list = await request(`${basePath}/months`)
      } catch (err) {
        if (!ignore) setListError(err.message)
        return
      }
      if (ignore) return
      setMonths(list)
      const queue = [...list]
      async function work() {
        while (!ignore && queue.length > 0) {
          const next = queue.shift()
          let result
          try {
            result = { data: await request(`${basePath}/months/${next}`) }
          } catch (err) {
            result = { error: err.message }
          }
          if (ignore) return
          setResults(current => ({ ...current, [next]: result }))
        }
      }
      // Two at a time, so iGsuite is not flooded.
      work()
      work()
    }
    load()
    return () => {
      ignore = true
    }
  }, [attempt, basePath])

  function startOver() {
    setMonths(null)
    setResults({})
    setListError('')
    setAttempt(count => count + 1)
  }

  function chooseMonth(value) {
    setCorrections({})
    setTicked({})
    setError('')
    setMonth(value)
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setPending(true)
    try {
      await request(basePath, {
        method: 'POST',
        body: {
          month,
          rows: results[month].data.rows
            .filter(row => ticked[row.deal_id])
            .map(row => ({
              deal_id: row.deal_id,
              profit: row.profit,
              correction: Number(corrections[row.deal_id] || 0),
            })),
        },
      })
      // The month is closed, so the page behind is out of date even if the dialog was cancelled.
      onSaved()
      // The ref is empty once the dialog is cancelled.
      if (dialogRef.current) onClose()
    } catch (err) {
      setError(err.message)
      setPending(false)
    }
  }

  // One line for each failed month, and one for each deal and reason over all months.
  function findProblems() {
    const failed = []
    const deals = new Map()
    for (const value of months) {
      const result = results[value]
      if (result.error) failed.push([value, `${formatMonth(value)}: ${result.error}`])
      for (const deal of result.data?.unavailable ?? []) {
        if (deal.status !== 'error') continue
        deals.set(`${deal.deal_id} ${deal.reason}`, `${dealName(deal)}: ${deal.reason}`)
      }
    }
    return [...failed, ...deals]
  }

  function choosePeriod() {
    if (listError) {
      return (
        <>
          <div className={styles.failure}>
            <p className={styles.error} role="alert">{listError}</p>
            <button className={styles.button} type="button" onClick={startOver}>Try again</button>
          </div>
          <div className={styles.actions}>
            <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          </div>
        </>
      )
    }
    const open = months?.filter(value => results[value]?.data?.open) ?? []
    const answered = Object.keys(results).length
    const done = months !== null && answered === months.length
    const problems = done ? findProblems() : []
    return (
      <>
        {open.length > 0 && (
          <div className={styles.months}>
            {open.map(value => (
              <button key={value} className={styles.button} type="button" onClick={() => chooseMonth(value)}>
                {formatMonth(value)}
              </button>
            ))}
          </div>
        )}
        {!done && (
          <p className={styles.muted} role="status">
            Checking months…{months && ` ${answered} of ${months.length}`}
          </p>
        )}
        {done && open.length === 0 && (
          <p className={styles.muted}>
            {problems.length > 0
              ? 'No months to close among those that could be read.'
              : 'No months to close.'}
          </p>
        )}
        {problems.length > 0 && (
          <ul className={styles.list}>
            {problems.map(([key, text]) => <li key={key}>{text}</li>)}
          </ul>
        )}
        <div className={styles.actions}>
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          {done && (
            <button className={styles.button} type="button" onClick={startOver}>Check again</button>
          )}
        </div>
      </>
    )
  }

  function dealRow(row) {
    const blocked = row.currency === null
    const label = `${row.streamer} and ${row.brand ?? '—'}`
    return (
      <tr key={row.deal_id}>
        <td>{row.streamer} ({row.username})</td>
        <td>
          {row.brand ?? '—'}
          {blocked && <span className={styles.note}>Add a currency to this brand first.</span>}
        </td>
        <td className={row.profit < 0 ? tableStyles.negative : undefined}>
          {formatMoney(row.profit, row.currency)}
        </td>
        <td>
          <input
            className={`${styles.input} ${styles.correction}`}
            type="number"
            step="0.01"
            min="-1000000000"
            max="1000000000"
            placeholder="0.00"
            aria-label={`Correction for ${label}`}
            value={corrections[row.deal_id] ?? ''}
            onChange={e => setCorrections(current => ({ ...current, [row.deal_id]: e.target.value }))}
            disabled={blocked || pending}
          />
        </td>
        <td>
          <input
            className={styles.checkbox}
            type="checkbox"
            aria-label={`Close for ${label}`}
            checked={ticked[row.deal_id] ?? false}
            onChange={e => setTicked(current => ({ ...current, [row.deal_id]: e.target.checked }))}
            disabled={blocked || pending}
          />
        </td>
      </tr>
    )
  }

  function closeStreamers() {
    const { rows, ignored, unavailable, closed_count: closedCount } = results[month].data
    const chosen = rows.filter(row => ticked[row.deal_id])
    return (
      // Closing cannot be undone, so Enter in a field must not submit. The buttons still take Enter.
      <form
        onSubmit={handleSubmit}
        onKeyDown={e => {
          if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault()
        }}
        autoComplete="off"
      >
        <h3 className={styles.heading}>{formatMonth(month)}</h3>
        <div className={tableStyles.wrapper}>
          <table className={tableStyles.table}>
            <thead>
              <tr>
                <th scope="col">Streamer</th>
                <th scope="col">Brand</th>
                <th scope="col">Profit</th>
                <th scope="col">Correction</th>
                <th scope="col">Close</th>
              </tr>
            </thead>
            <tbody>{rows.map(dealRow)}</tbody>
          </table>
        </div>
        {totalsByCurrency(chosen, corrections).map(([currency, total]) => (
          <dl key={currency} className={styles.totals}>
            {[
              ['Total Profit Generated', total.profit],
              ['Total Corrections', total.corrections],
              ['Remaining Profit', total.profit + total.corrections],
            ].map(([name, cents]) => (
              <div key={name}>
                <dt className={styles.label}>{name}</dt>
                <dd className={cents < 0 ? tableStyles.negative : undefined}>
                  {formatMoney(cents / 100, currency)}
                </dd>
              </div>
            ))}
          </dl>
        ))}
        {closedCount > 0 && (
          <p className={styles.note}>
            {closedCount === 1 ? '1 streamer is' : `${closedCount} streamers are`} already closed for
            this month.
          </p>
        )}
        {ignored.length > 0 && (
          <p className={styles.note}>
            {ignored.length === 1 ? '1 streamer' : `${ignored.length} streamers`} with a profit under
            10 {ignored.length === 1 ? 'is' : 'are'} not listed.
          </p>
        )}
        {unavailable.length > 0 && (
          <div className={styles.unavailable}>
            <h4 className={styles.label}>Cannot be closed now</h4>
            <ul className={styles.list}>
              {unavailable.map(deal => (
                <li key={deal.deal_id}>{dealName(deal)}: {deal.reason}</li>
              ))}
            </ul>
          </div>
        )}
        <div className={styles.actions}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <p className={styles.muted}>Closing cannot be undone.</p>
          <button className={styles.button} type="button" onClick={onClose}>Cancel</button>
          <button className={styles.button} type="button" onClick={() => setMonth(null)} disabled={pending}>
            Back
          </button>
          <button className={styles.primary} type="submit" disabled={pending || chosen.length === 0}>
            {pending ? 'Closing…' : 'Close month'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby="month-closure-title"
      onClose={onClose}
    >
      <h2 id="month-closure-title" className={styles.title}>Month Closure</h2>
      <ol className={styles.steps}>
        {STEPS.map((name, index) => (
          <li
            key={name}
            className={step === index + 1 ? styles.currentStep : undefined}
            aria-current={step === index + 1 ? 'step' : undefined}
          >
            {index + 1}. {name}
          </li>
        ))}
      </ol>
      {step === 1 ? choosePeriod() : closeStreamers()}
    </dialog>
  )
}
