import { countryName } from '../lib/countries.js'
import styles from './BrandFilters.module.css'

export const EMPTY_FILTERS = { search: '', main_geo: '' }

export default function ClientStatusFilters({ clients, filters, onChange }) {
  // Only the countries that some client has as its main GEO.
  const geoOptions = [...new Set(clients.map(client => client.main_geo))]
    .map(code => ({ value: code, label: countryName(code) }))
    .sort((a, b) => a.label.localeCompare(b.label))

  return (
    <div className={styles.filters}>
      <label className={`${styles.field} ${styles.searchField}`}>
        <span className={styles.label}>Search</span>
        <input
          className={styles.search}
          type="search"
          placeholder="Search names"
          value={filters.search}
          onChange={event => onChange({ ...filters, search: event.target.value })}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Main GEO</span>
        <select
          className={styles.select}
          value={filters.main_geo}
          onChange={event => onChange({ ...filters, main_geo: event.target.value })}
        >
          <option value="">All</option>
          {geoOptions.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
      {Object.values(filters).some(Boolean) && (
        <button className={styles.button} type="button" onClick={() => onChange(EMPTY_FILTERS)}>
          Clear filters
        </button>
      )}
    </div>
  )
}
