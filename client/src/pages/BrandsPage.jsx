import { useCallback, useEffect, useRef, useState } from 'react'
import BrandFilters, { EMPTY_FILTERS } from '../components/BrandFilters.jsx'
import BrandFormDialog from '../components/BrandFormDialog.jsx'
import BrandsTable from '../components/BrandsTable.jsx'
import { request } from '../lib/api.js'
import styles from './BrandsPage.module.css'

// An empty filter matches everything. Filters combine with AND.
function matches(brand, { search, main_geo, payment_type }) {
  return (
    brand.brand.toLowerCase().includes(search.trim().toLowerCase()) &&
    (!main_geo || brand.main_geos.includes(main_geo)) &&
    (!payment_type || brand.payment_type === payment_type)
  )
}

export default function BrandsPage() {
  const [brands, setBrands] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [error, setError] = useState('')
  // The number of the open Add dialog, or null. Each opening gets a new one.
  const [adding, setAdding] = useState(null)
  const addCount = useRef(0)
  const [viewing, setViewing] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setBrands(await request('/api/brands'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Brands'
    load()
  }, [load])

  // An edit can remove the last brand of the filtered country. Its option goes
  // with it, so the select would show "All" while still filtering.
  if (filters.main_geo && brands && !brands.some(brand => brand.main_geos.includes(filters.main_geo))) {
    setFilters({ ...filters, main_geo: '' })
  }

  const visible = brands?.filter(brand => matches(brand, filters))

  // The new brand goes first, as the server would list it, with no filter hiding it.
  function handleCreated(brand, dialog) {
    setBrands(current => [brand, ...current])
    setFilters(EMPTY_FILTERS)
    setAdding(current => (current === dialog ? null : current))
  }

  // Both close only their own dialog: a request can finish after that dialog
  // was cancelled and another one opened.
  function handleSaved(saved) {
    setBrands(current => current.map(brand => (brand.id === saved.id ? saved : brand)))
    setViewing(current => (current?.id === saved.id ? null : current))
  }

  function renderContent() {
    if (error) {
      return (
        <div className={styles.failure}>
          <p className={styles.error} role="alert">{error}</p>
          <button className={styles.button} type="button" onClick={load}>Try again</button>
        </div>
      )
    }
    if (!brands) return <p className={styles.muted}>Loading brands…</p>
    if (brands.length === 0) return <p className={styles.muted}>No brands yet.</p>
    return (
      <>
        <BrandFilters brands={brands} filters={filters} onChange={setFilters} />
        {visible.length === 0
          ? <p className={styles.muted}>No brands match these filters.</p>
          : <BrandsTable brands={visible} onView={setViewing} />}
      </>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Brands</h1>
          {visible && (
            <p className={styles.muted}>{visible.length} {visible.length === 1 ? 'brand' : 'brands'}</p>
          )}
        </div>
        {brands && (
          <button className={styles.addButton} type="button" onClick={() => setAdding(++addCount.current)}>
            New Brand
          </button>
        )}
      </div>
      {renderContent()}
      {adding && (
        <BrandFormDialog
          key={adding}
          onClose={() => setAdding(null)}
          onSaved={brand => handleCreated(brand, adding)}
        />
      )}
      {viewing && (
        <BrandFormDialog
          key={viewing.id}
          brand={viewing}
          onClose={() => setViewing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}
