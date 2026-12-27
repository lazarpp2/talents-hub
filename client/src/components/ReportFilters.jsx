import { PERIODS, toDateString } from '../lib/periods.js'
import styles from './ReportFilters.module.css'

export const EMPTY_FILTERS = { client_id: '', brand_id: '' }

// One option for each id among the rows, sorted by label.
function optionsFrom(rows, idKey, labelOf) {
  const labels = new Map((rows ?? []).map(row => [row[idKey], labelOf(row)]))
  return [...labels]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

export default function ReportFilters({
  rows,
  period,
  range,
  filters,
  split,
  onPeriodChange,
  onRangeChange,
  onFiltersChange,
  onSplitChange,
}) {
  const today = toDateString(new Date())
  const fields = [
    {
      key: 'client_id',
      label: 'Streamer',
      options: optionsFrom(rows, 'client_id', row => `${row.streamer} (${row.username})`),
    },
    { key: 'brand_id', label: 'Brand', options: optionsFrom(rows, 'brand_id', row => row.brand) },
  ]

  return (
    <div className={styles.filters}>
      <div className={styles.periods} role="group" aria-label="Period">
        {PERIODS.map(({ value, label }) => (
          <button
            key={value}
            className={value === period ? `${styles.button} ${styles.chosen}` : styles.button}
            type="button"
            aria-pressed={value === period}
            onClick={() => onPeriodChange(value)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className={styles.fields}>
        {period === 'custom' && (
          <>
            <label className={styles.field}>
              <span className={styles.label}>From</span>
              <input
                className={styles.control}
                type="date"
                value={range.start}
                max={range.end || today}
                onChange={event => onRangeChange({ ...range, start: event.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>To</span>
              <input
                className={styles.control}
                type="date"
                value={range.end}
                min={range.start}
                max={today}
                onChange={event => onRangeChange({ ...range, end: event.target.value })}
              />
            </label>
          </>
        )}
        {fields.map(({ key, label, options }) => (
          <label key={key} className={styles.field}>
            <span className={styles.label}>{label}</span>
            <select
              className={styles.control}
              value={filters[key]}
              disabled={rows === null}
              onChange={event => onFiltersChange({ ...filters, [key]: event.target.value })}
            >
              <option value="">All</option>
              {options.map(option => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        ))}
        <label className={styles.switch}>
          <input
            type="checkbox"
            role="switch"
            checked={split}
            onChange={event => onSplitChange(event.target.checked)}
          />
          Split per casino
        </label>
        {Object.values(filters).some(Boolean) && (
          <button className={styles.button} type="button" onClick={() => onFiltersChange(EMPTY_FILTERS)}>
            Clear filters
          </button>
        )}
      </div>
    </div>
  )
}
