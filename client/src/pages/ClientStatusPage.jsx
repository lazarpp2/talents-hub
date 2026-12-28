import { useCallback, useEffect, useState } from 'react'
import ClientStatusDialog from '../components/ClientStatusDialog.jsx'
import ClientStatusFilters, { EMPTY_FILTERS } from '../components/ClientStatusFilters.jsx'
import ClientStatusTable from '../components/ClientStatusTable.jsx'
import { request } from '../lib/api.js'
import styles from './InvoicingTabPage.module.css'

// An empty filter matches everything. Filters combine with AND.
function matches(client, { search, main_geo }) {
  const text = search.trim().toLowerCase()
  return (
    (!text || [client.username, client.streamer].some(name => name.toLowerCase().includes(text))) &&
    (!main_geo || client.main_geo === main_geo)
  )
}

// The clients of one status: the Fraud and Stopped tabs.
export default function ClientStatusPage({ status, title }) {
  const [clients, setClients] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [error, setError] = useState('')
  // The client whose status is being changed, or null.
  const [editing, setEditing] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      setClients(await request('/api/clients'))
    } catch (err) {
      setError(err.message)
    }
  }, [])

  useEffect(() => {
    document.title = `Talents Hub — ${title}`
    load()
  }, [title, load])

  const inSection = clients?.filter(client => client.status === status)

  // A status change can remove the last client of the filtered main GEO. Its option goes with
  // it, so the select would show "All" while still filtering.
  if (filters.main_geo && inSection && !inSection.some(client => client.main_geo === filters.main_geo)) {
    setFilters({ ...filters, main_geo: '' })
  }

  const visible = inSection?.filter(client => matches(client, filters))

  // Closes only its own dialog: a request can finish after that dialog was cancelled and
  // another one opened.
  function handleSaved(saved) {
    setClients(current => current.map(client => (client.id === saved.id ? saved : client)))
    setEditing(current => (current?.id === saved.id ? null : current))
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
    if (inSection.length === 0) return <p className={styles.muted}>No {title.toLowerCase()} clients.</p>
    return (
      <>
        <ClientStatusFilters clients={inSection} filters={filters} onChange={setFilters} />
        {visible.length === 0
          ? <p className={styles.muted}>No clients match these filters.</p>
          : <ClientStatusTable clients={visible} onEdit={setEditing} />}
      </>
    )
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>{title}</h2>
          {visible && (
            <p className={styles.muted}>{visible.length} {visible.length === 1 ? 'client' : 'clients'}</p>
          )}
        </div>
      </div>
      {renderContent()}
      {editing && (
        <ClientStatusDialog
          key={editing.id}
          client={editing}
          onClose={() => setEditing(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  )
}
