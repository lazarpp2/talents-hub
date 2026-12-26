import { PAYMENT_TYPES } from '../../../shared/clientOptions.js'
import { countryName } from '../lib/countries.js'
import styles from './BrandFilters.module.css'

export const EMPTY_FILTERS = { search: '', main_geo: '', payment_type: '' }

export default function BrandFilters({ brands, filters, onChange }) {
  // Only the countries that some brand has among its main GEOs.
  const geoOptions = [...new Set(brands.flatMap(brand => brand.main_geos))]
    .map(code => ({ value: code, label: countryName(code) }))
    .sort((a, b) => a.label.localeCompare(b.label))

  const fields = [
    { key: 'main_geo', label: 'Main GEO', options: geoOptions },
    { key: 'payment_type', label: 'Payment Type', options: PAYMENT_TYPES },
  ]

  return (
    <div className={styles.filters}>
      <label className={`${styles.field} ${styles.searchField}`}>
        <span className={styles.label}>Search</span>
        <input
          className={styles.search}
          type="search"
          placeholder="Search by brand"
          value={filters.search}
          onChange={event => onChange({ ...filters, search: event.target.value })}
        />
      </label>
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
