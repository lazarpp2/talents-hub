import { FaEye } from 'react-icons/fa6'
import { BRAND_CURRENCIES, PAYMENT_TYPES, labelFor } from '../../../shared/clientOptions.js'
import CountryFlag from './CountryFlag.jsx'
import styles from './BrandsTable.module.css'

const displayUrl = url => url.replace(/^https?:\/\//i, '').replace(/\/$/, '')

export default function BrandsTable({ brands, onView }) {
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Brand</th>
            <th scope="col">URL</th>
            <th scope="col">Main GEOs</th>
            <th scope="col">Payment Type</th>
            <th scope="col">Currency</th>
            <th scope="col">Telegram</th>
            <th scope="col"><span className={styles.visuallyHidden}>Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {brands.map(brand => (
            <tr key={brand.id}>
              <td><span className={styles.truncate} title={brand.brand}>{brand.brand}</span></td>
              <td>
                <a
                  className={`${styles.link} ${styles.truncate}`}
                  href={brand.base_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={brand.base_url}
                >
                  {displayUrl(brand.base_url)}
                </a>
              </td>
              <td>
                <div className={styles.geos}>
                  {brand.main_geos.map(code => <CountryFlag key={code} code={code} />)}
                </div>
              </td>
              <td>{labelFor(PAYMENT_TYPES, brand.payment_type)}</td>
              <td>
                {brand.currency
                  ? labelFor(BRAND_CURRENCIES, brand.currency)
                  : <span className={styles.muted}>—</span>}
              </td>
              <td>
                {brand.telegram
                  ? <span className={styles.truncate} title={brand.telegram}>{brand.telegram}</span>
                  : <span className={styles.muted}>—</span>}
              </td>
              <td>
                <button
                  className={styles.iconButton}
                  type="button"
                  onClick={() => onView(brand)}
                  aria-label={`View ${brand.brand}`}
                  title={`View ${brand.brand}`}
                >
                  <FaEye aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
