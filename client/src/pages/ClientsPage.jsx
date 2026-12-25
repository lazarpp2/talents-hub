import { useCallback, useEffect, useState } from 'react'
import AddClientDialog from '../components/AddClientDialog.jsx'
import ClientFilters, { EMPTY_FILTERS } from '../components/ClientFilters.jsx'
import ClientsTable from '../components/ClientsTable.jsx'
import { request } from '../lib/api.js'
import styles from './ClientsPage.module.css'

// An empty filter matches everything. Filters combine with AND.
function matches(client, { type, country, deal_model, crypto }) {
  return (
    (!type || client.type === type) &&
    (!country || client.main_geo === country) &&
    (!deal_model || client.deal_model === deal_model) &&
    (!crypto || client.crypto_brands === (crypto === 'yes'))
  )
}

export default function ClientsPage() {
  const [clients, setClients] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      setClients(await request('/api/clients'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = 'Talents Hub — Clients'
    load()
  }, [load])

  const visible = clients?.filter(client => matches(client, filters))

  // The new client goes first, as the server would list it, with no filter hiding it.
  function handleCreated(client) {
    setClients(current => [client, ...current])
    setFilters(EMPTY_FILTERS)
    setAdding(false)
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
    if (!clients) return <p className={styles.muted}>Loading clients…</p>
    if (clients.length === 0) return <p className={styles.muted}>No clients yet.</p>
    return (
      <>
        <ClientFilters clients={clients} filters={filters} onChange={setFilters} />
        {visible.length === 0
          ? <p className={styles.muted}>No clients match these filters.</p>
          : <ClientsTable clients={visible} />}
      </>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h1 className={styles.title}>Clients</h1>
          {visible && (
            <p className={styles.muted}>{visible.length} {visible.length === 1 ? 'client' : 'clients'}</p>
          )}
        </div>
        {clients && (
          <button className={styles.addButton} type="button" onClick={() => setAdding(true)}>
            Add client
          </button>
        )}
      </div>
      {renderContent()}
      {adding && <AddClientDialog onClose={() => setAdding(false)} onCreated={handleCreated} />}
    </div>
  )
}
