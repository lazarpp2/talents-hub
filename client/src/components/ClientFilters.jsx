import { CLIENT_TYPES, DEAL_MODELS } from '../../../shared/clientOptions.js'
import { countryName } from '../lib/countries.js'
import styles from './ClientFilters.module.css'

export const EMPTY_FILTERS = { type: '', country: '', deal_model: '', crypto: '' }

const CRYPTO_OPTIONS = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
]

export default function ClientFilters({ clients, filters, onChange }) {
  // Only the countries that some client has as its main GEO.
  const countryOptions = [...new Set(clients.map(client => client.main_geo))]
    .map(code => ({ value: code, label: countryName(code) }))
    .sort((a, b) => a.label.localeCompare(b.label))

  const fields = [
    { key: 'type', label: 'Type', options: CLIENT_TYPES },
    { key: 'country', label: 'Country', options: countryOptions },
    { key: 'deal_model', label: 'Deal Model', options: DEAL_MODELS },
    { key: 'crypto', label: 'Crypto', options: CRYPTO_OPTIONS },
  ]

  return (
    <div className={styles.filters}>
      {fields.map(({ key, label, options }) => (
        <label key={key} className={styles.field}>
          <span className={styles.label}>{label}</span>
          <select
            className={styles.select}
            value={filters[key]}
            onChange={event => onChange({ ...filters, [key]: event.target.value })}
          >
            <option value="">All</option>
            {options.map(option => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
        </label>
      ))}
      {Object.values(filters).some(Boolean) && (
        <button className={styles.button} type="button" onClick={() => onChange(EMPTY_FILTERS)}>
          Clear filters
        </button>
      )}
    </div>
  )
}
