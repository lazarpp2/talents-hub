import { useState } from 'react'
import { COUNTRIES, countryName } from '../lib/countries.js'
import CountryFlag from './CountryFlag.jsx'
import styles from './CountryMultiSelect.module.css'

// value is an array of country codes. exclude is one code that cannot be picked.
export default function CountryMultiSelect({ id, value, onChange, exclude }) {
  const [search, setSearch] = useState('')

  const query = search.trim().toLowerCase()
  const matches = COUNTRIES.filter(({ code, name }) =>
    code !== exclude &&
    (name.toLowerCase().includes(query) || code.toLowerCase().includes(query)))

  const remove = code => onChange(value.filter(selected => selected !== code))

  return (
    <div className={styles.select}>
      {value.length > 0 && (
        <ul className={styles.chips}>
          {value.map(code => (
            <li key={code} className={styles.chip}>
              <CountryFlag code={code} />
              <button
                className={styles.remove}
                type="button"
                onClick={() => remove(code)}
                aria-label={`Remove ${countryName(code)}`}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        className={styles.input}
        type="text"
        placeholder="Search countries"
        autoComplete="off"
        value={search}
        onChange={event => setSearch(event.target.value)}
        // Enter would otherwise submit the surrounding form.
        onKeyDown={event => {
          if (event.key === 'Enter') event.preventDefault()
        }}
      />
      <div className={styles.list}>
        {matches.length === 0 && <p className={styles.empty}>No countries found</p>}
        {matches.map(({ code, name }) => (
          <label key={code} className={styles.option}>
            <input
              type="checkbox"
              checked={value.includes(code)}
              onChange={event => (event.target.checked ? onChange([...value, code]) : remove(code))}
            />
            <CountryFlag code={code} />
            <span>{name}</span>
          </label>
        ))}
      </div>
    </div>
  )
}
